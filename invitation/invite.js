(function () {
  const C = window.INVITE, API = window.InviteAPI;
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nf = new Intl.NumberFormat("ar-EG");

  // ---------- fill text from config ----------
  document.querySelectorAll("[data-k]").forEach((el) => {
    const v = el.dataset.k.split(".").reduce((o, k) => (o == null ? o : o[k]), C);
    if (v != null) el.textContent = v;
  });
  $("#venueLink").href = C.mapsUrl;
  // the couple's names are drawn as calligraphy images (reed-pen Ruqaa, burgundy ink) so every phone shows them;
  // if the names in config.js change, plain text is used instead
  const bare = (t) => (t || "").replace(/[\u064B-\u0652\u0670]/g, "").trim();
  const baked = { groom: "محمد", bride: "نور" };
  document.querySelectorAll("[data-name]").forEach((el) => {
    const who = el.dataset.name, name = C[who] && C[who].name;
    if (bare(name) === baked[who]) {
      const img = new Image(); img.src = "assets/name-" + who + ".webp"; img.alt = name; img.className = "name-img";
      el.appendChild(img);
    } else el.textContent = name || "";
  });

  const pl = document.querySelector(".pass-label");
  if (pl) pl.textContent = "حفل زفاف " + bare(C.groom && C.groom.name) + " و " + bare(C.bride && C.bride.name);

  // ---------- guest from link ----------
  const qs = new URLSearchParams(location.search);
  let gid = (qs.get("id") || "").toUpperCase();
  let tok = qs.get("t") || "";
  if (!gid && API.demo) { gid = "G001"; tok = "demo1234abcd"; }

  // ================= envelope → gates =================
  // V holds every moving part (0→1): t top flap, b bottom flap, s side flaps, z camera settle, g gates.
  const stage = $("#stage"), world = $("#world"), hit = $("#hit"), hint = $("#hint"), envelope = $("#envelope");
  const flap = $("#flapT");
  const V = { t: 0, b: 0, s: 0, z: 0, g: 0 };
  let opened = false, cracked = false, seq = null;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => 0.5 - Math.cos(Math.PI * x) / 2;
  const easeIn = (x) => x * x;
  const linear = (x) => x;

  let audio = null;
  function sound(kind, len) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const peel = kind === "peel";
      const ac = audio, t0 = ac.currentTime, dur = peel ? 0.22 : (len || 1.3);
      const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = buf.getChannelData(0);
      // peel: soft crackle of paper letting go of the wax; otherwise a paper rustle
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (peel ? (Math.random() < 0.08 ? 1 : 0.25) * (1 - i / d.length) : 1);
      const src = ac.createBufferSource(); src.buffer = buf;
      const fl = ac.createBiquadFilter(); fl.type = "bandpass";
      fl.frequency.value = peel ? 1800 : 1200; fl.Q.value = peel ? 0.9 : 0.6;
      const g = ac.createGain();
      if (peel) { g.gain.setValueAtTime(0.22, t0); }
      else {
        g.gain.setValueAtTime(0, t0);
        [0.05, 0.3, 0.6].filter((t) => t < dur - 0.3).forEach((t, i) => {
          g.gain.linearRampToValueAtTime(0.08 - i * 0.02, t0 + t + 0.08);
          g.gain.linearRampToValueAtTime(0.012, t0 + t + 0.3);
        });
        g.gain.linearRampToValueAtTime(0, t0 + dur);
      }
      src.connect(fl).connect(g).connect(ac.destination); src.start();
    } catch (e) {}
  }

  function draw() {
    flap.style.setProperty("--a", V.t.toFixed(4));
    flap.style.setProperty("--sh", (0.4 * Math.sin(clamp(V.t, 0, 0.5) * Math.PI)).toFixed(3));
    envelope.style.setProperty("--d", easeIn(V.b).toFixed(4));
    world.style.setProperty("--ws", (lerp(1.12, 1.0, easeInOut(V.z)) + 0.035 * easeInOut(V.g)).toFixed(4));
    world.style.setProperty("--g", easeInOut(V.g).toFixed(4));
  }

  // ---- timeline runner: steps of {to:{key:value}, d(ms), e, at} played in order ----
  function play(steps, done) {
    stop();
    const run = { i: 0, t0: 0, from: null, raf: 0 };
    seq = run;
    const next = () => {
      if (seq !== run) return;
      const s = steps[run.i];
      if (!s) { seq = null; if (done) done(); return; }
      run.from = {}; for (const k in s.to) run.from[k] = V[k];
      run.t0 = performance.now();
      if (s.at) s.at();
      run.raf = requestAnimationFrame(tick);
    };
    const tick = (now) => {
      if (seq !== run) return;
      const s = steps[run.i], t = s.d ? clamp((now - run.t0) / s.d, 0, 1) : 1, e = (s.e || easeInOut)(t);
      for (const k in s.to) V[k] = lerp(run.from[k], s.to[k], e);
      draw();
      if (t < 1) run.raf = requestAnimationFrame(tick); else { run.i++; next(); }
    };
    next();
  }
  function stop() { if (seq) { cancelAnimationFrame(seq.raf); seq = null; } }

  // a hand lifts the top flap by its tip (the seal comes with it), then the others fall open
  const restSteps = () => [
    { to: { t: 1 }, d: 950 * (1 - V.t) + 120, e: V.t < 0.1 ? easeInOut : easeOut, at: () => sound("rustle", 1.1) },
    { to: {}, d: 260 },
    { to: { b: 1, z: 1 }, d: 1100, e: linear },
    { to: {}, d: 10, at: () => { envelope.classList.add("gone"); stage.classList.add("reveal"); } },
    { to: { g: 1 }, d: 2600, e: linear, at: () => sound("rustle", 1.6) }
  ];
  function crack() {
    if (cracked) return;
    cracked = true;
    askTilt();
    stage.classList.add("cracked");
    sound("peel");
    if (navigator.vibrate) navigator.vibrate(12);
  }
  function autoOpen() {
    crack();
    if (reduce) { Object.assign(V, { t: 1, b: 1, s: 1, z: 1, g: 1 }); draw(); envelope.classList.add("gone"); stage.classList.add("reveal"); finish(); return; }
    const lift = V.t < 0.07 ? [{ to: { t: 0.07 }, d: 380, e: easeOut }, { to: { t: 0.08 }, d: 170, e: linear }] : [];
    play([...lift, ...restSteps()], finish);
  }
  function finish() {
    if (opened) return;
    opened = true;
    stage.classList.add("opened");
    document.body.classList.add("is-open");
    ambient();
  }

  // ---- finger: drag up from the seal to lift the top flap ----
  let ptr = null;
  hit.addEventListener("pointerdown", (e) => {
    if (opened || seq) return;
    ptr = { id: e.pointerId, y0: e.clientY, x0: e.clientX, t0: V.t, moved: false, hist: [] };
    hit.setPointerCapture(e.pointerId);
  });
  hit.addEventListener("pointermove", (e) => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dy = e.clientY - ptr.y0;
    if (!ptr.moved && Math.hypot(e.clientX - ptr.x0, dy) < 8) return;
    if (!ptr.moved) { ptr.moved = true; crack(); ptr.t0 = V.t; }
    V.t = clamp(ptr.t0 - dy / (stage.clientHeight * 0.45), 0, 1);
    ptr.hist.push([performance.now(), V.t]); if (ptr.hist.length > 6) ptr.hist.shift();
    draw();
  });
  function release(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    const p = ptr; ptr = null;
    if (!p.moved) { autoOpen(); return; }
    const h = p.hist, v = h.length > 1 ? (h[h.length - 1][1] - h[0][1]) / Math.max(1, h[h.length - 1][0] - h[0][0]) * 1000 : 0;
    if (V.t > 0.35 || v > 1.2) play(restSteps(), finish);
    else play([{ to: { t: 0 }, d: 320, e: easeOut }]);
  }
  hit.addEventListener("pointerup", release);
  hit.addEventListener("pointercancel", release);
  hit.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); autoOpen(); } });

  // ---- the personal pass lives on its own screen ----
  function showPass(on, push) {
    document.body.classList.toggle("view-pass", on);
    window.scrollTo(0, 0);
    if (on && push) try { history.pushState({ pass: 1 }, "", "#pass"); } catch (e) {}
  }
  $("#toPass").addEventListener("click", () => showPass(true, true));
  $("#backInvite").addEventListener("click", () => { if (history.state && history.state.pass) history.back(); else showPass(false); });
  addEventListener("popstate", () => showPass(!!(history.state && history.state.pass)));
  try { if (location.hash === "#pass") history.replaceState(null, "", location.pathname + location.search); } catch (e) {}

  $("#replay").addEventListener("click", () => {
    if (document.body.classList.contains("view-pass")) { showPass(false); if (history.state && history.state.pass) history.back(); }
    setTimeout(() => {
      stop();
      opened = false; cracked = false;
      Object.assign(V, { t: 0, b: 0, s: 0, z: 0, g: 0 });
      stage.classList.remove("opened", "cracked", "reveal");
      envelope.classList.remove("gone", "falling");
      document.body.classList.remove("is-open");
      world.style.removeProperty("--px"); world.style.removeProperty("--py");
      draw();
    }, 50);
  });
  draw();

  // ---------- parallax (mouse / phone motion) once open ----------
  let tiltOn = false;
  function tilt(x, y) { // x,y in -1..1
    if (reduce || !opened) return;
    world.style.setProperty("--px", (x * -6).toFixed(1) + "px");
    world.style.setProperty("--py", (y * -6).toFixed(1) + "px");
  }
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = stage.getBoundingClientRect();
    tilt(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  });
  function onOrient(e) {
    if (e.gamma == null) return;
    tilt(clamp(e.gamma / 25, -1, 1), clamp((e.beta - 45) / 25, -1, 1));
  }
  function askTilt() {
    if (tiltOn || reduce) return;
    tiltOn = true;
    const DO = window.DeviceOrientationEvent;
    if (DO && typeof DO.requestPermission === "function") {
      DO.requestPermission().then((s) => s === "granted" && addEventListener("deviceorientation", onOrient)).catch(() => {});
    } else if (DO) addEventListener("deviceorientation", onOrient);
  }

  // ---------- particles ----------
  const cv = $("#fx"), ctx = cv.getContext("2d");
  let parts = [], raf = 0, ambientOn = false;
  function size() {
    const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    cv.width = r.width * d; cv.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  size(); addEventListener("resize", size);
  const W = () => cv.width / Math.min(2, devicePixelRatio || 1);
  const H = () => cv.height / Math.min(2, devicePixelRatio || 1);
  const golds = ["#fffaf0", "#f3e2b8", "#ffffff", "#ead2a0", "#fff4d8"];
  function petal(top) {
    parts.push({ x: Math.random() * W(), y: top ? -20 - Math.random() * H() * 0.6 : -20, vx: -0.3 + Math.random() * 0.6,
      vy: 0.6 + Math.random() * 0.9, g: 0, r: 4 + Math.random() * 4, rot: Math.random() * 6, vr: -0.04 + Math.random() * 0.08,
      sway: Math.random() * 6, life: 1, decay: 0.0018, c: Math.random() < 0.5 ? "#f6e9e2" : "#efd9c9", petal: true });
  }
  function ambient() {
    if (reduce || ambientOn) return;
    ambientOn = true;
    (function tick() {
      if (!opened) { ambientOn = false; return; }
      if (!document.hidden && parts.length < 30) {
        parts.push({ x: Math.random() * W(), y: H() * (0.1 + Math.random() * 0.8), vx: 0, vy: -0.15, g: 0, r: 0.8 + Math.random() * 1.4,
          life: 0.01, grow: true, decay: 0.004, c: golds[(Math.random() * golds.length) | 0], spark: true });
        if (Math.random() < 0.25) petal(false);
        loop();
      }
      setTimeout(tick, 700);
    })();
  }
  function loop() {
    if (raf) return;
    const step = () => {
      ctx.clearRect(0, 0, W(), H());
      parts = parts.filter((p) => p.life > 0 && p.y < H() + 30);
      for (const p of parts) {
        p.vy += p.g; p.x += p.vx; p.y += p.vy;
        if (p.grow) { p.life += 0.02; if (p.life >= 1) p.grow = false; } else p.life -= p.decay;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        if (p.petal) {
          p.rot += p.vr; p.sway += 0.03; p.x += Math.sin(p.sway) * 0.5;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "rgba(200,150,120,.25)"; ctx.beginPath(); ctx.ellipse(p.r * 0.2, 0, p.r * 0.5, p.r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else {
          if (p.crumb) { ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.r * 1.6, p.r); continue; }
          ctx.fillStyle = p.c; ctx.shadowColor = p.c; ctx.shadowBlur = 6;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        }
      }
      ctx.globalAlpha = 1;
      raf = parts.length ? requestAnimationFrame(step) : 0;
    };
    raf = requestAnimationFrame(step);
  }

  // ---------- personal pass ----------
  const pass = $("#pass"), pill = $("#pill"), msg = $("#passMsg");
  const stamp = document.createElement("span");
  stamp.className = "stamp"; stamp.textContent = "تم الدخول";
  pass.appendChild(stamp);
  if (API.demo) {
    $("#demoNote").hidden = false;
    $("#demoReset").addEventListener("click", async () => { await API.resetDemo(); localStorage.removeItem("inv_device"); location.reload(); });
  }
  let info = null, poll = 0;

  const fmtTime = (iso) => new Date(iso).toLocaleString("ar-EG", { weekday: "long", hour: "numeric", minute: "2-digit" });

  function drawQR(real) {
    const url = new URL("checkin.html", location.href);
    url.search = real ? new URLSearchParams({ id: gid, t: tok }).toString() : "?x=0000000000000000000000";
    const q = qrcode(0, "M"); q.addData(url.toString()); q.make();
    $("#qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    $("#qr svg").setAttribute("shape-rendering", "crispEdges");
  }

  function render(state, data) {
    pass.dataset.state = state;
    msg.textContent = "";
    drawQR(state === "valid");
    if (data && data.name) { $("#passName").textContent = data.name; }
    if (data && data.code) $("#passCode").textContent = data.code;
    switch (state) {
      case "valid": pill.textContent = "صالحة للدخول · شخص واحد"; break;
      case "used": pill.textContent = "تم استخدام البطاقة"; msg.textContent = data && data.usedAt ? "سُجّل الدخول " + fmtTime(data.usedAt) : ""; break;
      case "other_device":
        pill.textContent = "مفعّلة على جهاز آخر";
        msg.textContent = "هذه البطاقة شخصية ومرتبطة بجوال صاحبها، ولا يمكن استخدامها من جهاز آخر. للاستفسار تواصل مع أصحاب الدعوة.";
        $("#passHint").hidden = true; break;
      case "invalid":
        pill.textContent = "رابط غير صالح"; $("#passName").textContent = "—";
        msg.textContent = "تأكد إنك فتحت الرابط الخاص اللي وصلك كاملاً."; break;
      case "public":
        pill.textContent = "البطاقة غير متاحة"; $("#passName").textContent = "دعوة عامة";
        msg.textContent = "البطاقة الشخصية تظهر فقط في الرابط الخاص اللي وصلك من أصحاب الدعوة."; $("#passHint").hidden = true; break;
      case "error":
        pill.textContent = "تعذّر الاتصال — اضغط للمحاولة"; break;
    }
  }

  async function check() {
    if (!gid || !tok) { render("public"); return; }
    const r = await API.open(gid, tok);
    if (!r.ok) { render(r.error === "invalid" ? "invalid" : "error"); return; }
    info = r;
    render(r.state, r);
    if (r.state === "valid" && !poll) poll = setInterval(() => { if (!document.hidden) refresh(); }, 15000);
    if (r.state !== "valid" && poll) { clearInterval(poll); poll = 0; }
  }
  async function refresh() {
    const r = await API.open(gid, tok);
    if (r.ok && r.state !== pass.dataset.state) { info = r; render(r.state, r); if (r.state !== "valid") { clearInterval(poll); poll = 0; } }
  }
  check();
  document.addEventListener("visibilitychange", () => { if (!document.hidden && info) refresh(); });

  // ---------- staff: tap the card ----------
  const dlg = $("#staff");
  pass.addEventListener("click", () => {
    const st = pass.dataset.state;
    if (st === "error") { render("loading"); pill.textContent = "جارِ التحقق…"; check(); return; }
    if (st !== "valid" && st !== "used") return;
    $("#staffAsk").hidden = false; $("#staffResult").hidden = true;
    $("#staffWho").textContent = info ? info.name : "";
    $("#pin").value = ""; $("#pinErr").textContent = "";
    dlg.showModal();
    setTimeout(() => $("#pin").focus(), 60);
  });
  $("#pin").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); confirmEntry(); } });
  $("#confirmEntry").addEventListener("click", confirmEntry);

  let busy = false;
  async function confirmEntry() {
    if (busy) return;
    const pin = $("#pin").value.trim();
    if (!pin) { $("#pinErr").textContent = "اكتب الرقم السري"; return; }
    busy = true; $("#confirmEntry").textContent = "جارِ التسجيل…";
    const r = await API.checkin(gid, tok, pin);
    busy = false; $("#confirmEntry").textContent = "تأكيد الدخول";
    $("#pin").value = "";
    if (!r.ok) {
      $("#pinErr").textContent = r.error === "pin" ? "الرقم السري غير صحيح" : r.error === "locked" ? "محاولات كثيرة، انتظر قليلاً" : r.error === "invalid" ? "البطاقة غير صالحة" : "تعذّر الاتصال، حاول مرة ثانية";
      return;
    }
    const ok = r.result === "admitted";
    $("#bigMark").className = "big-mark " + (ok ? "ok" : "no");
    $("#bigMark").textContent = ok ? "✓" : "✕";
    $("#resTitle").textContent = ok ? "تم تسجيل الدخول" : "البطاقة مستخدمة مسبقاً";
    $("#resName").textContent = r.name || "";
    $("#resTime").textContent = ok ? "أهلاً وسهلاً — يُسمح بدخول شخص واحد" : "سُجّل الدخول " + fmtTime(r.usedAt) + " — لا يُسمح بالدخول";
    $("#staffAsk").hidden = true; $("#staffResult").hidden = false;
    if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]);
    info = Object.assign({}, info, { state: "used", usedAt: r.usedAt });
    render("used", info);
    if (poll) { clearInterval(poll); poll = 0; }
  }
})();
