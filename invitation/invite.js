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

  // ---------- guest from link ----------
  const qs = new URLSearchParams(location.search);
  let gid = (qs.get("id") || "").toUpperCase();
  let tok = qs.get("t") || "";
  if (!gid && API.demo) { gid = "G001"; tok = "demo1234abcd"; }

  // ================= envelope: opened by hand =================
  // One value q drives the whole thing: 0→1 lifts the flap (0°→180°), 1→2 pulls the card out.
  // After that f 0→1 brings the card forward to full size while the envelope sinks away.
  const scene = $("#scene"), card = $("#card"), flap = $("#flap"), hit = $("#hit"), hint = $("#hint");
  const HINT0 = hint.textContent;
  let q = 0, f = 0, opened = false, cracked = false, seq = null;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => 0.5 - Math.cos(Math.PI * x) / 2;
  const linear = (x) => x;
  const cq = (v) => v.toFixed(3) + "cqw";

  let audio = null;
  function sound(kind, len) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const ac = audio, t0 = ac.currentTime, dur = kind === "crack" ? 0.09 : (len || 1.3);
      const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (kind === "crack" ? Math.pow(1 - i / d.length, 3) : 1);
      const src = ac.createBufferSource(); src.buffer = buf;
      const fl = ac.createBiquadFilter(); fl.type = "bandpass";
      fl.frequency.value = kind === "crack" ? 2600 : 1400; fl.Q.value = kind === "crack" ? 1.2 : 0.6;
      const g = ac.createGain();
      if (kind === "crack") { g.gain.setValueAtTime(0.5, t0); }
      else { // paper slide: a few soft swells
        g.gain.setValueAtTime(0, t0);
        [0.05, 0.3, 0.6, 0.9].filter((t) => t < dur - 0.3).forEach((t, i) => {
          g.gain.linearRampToValueAtTime(0.1 - i * 0.02, t0 + t + 0.08);
          g.gain.linearRampToValueAtTime(0.015, t0 + t + 0.3);
        });
        g.gain.linearRampToValueAtTime(0, t0 + dur);
      }
      src.connect(fl).connect(g).connect(ac.destination); src.start();
    } catch (e) {}
  }

  function draw() {
    const a = clamp(q, 0, 1), p = clamp(q - 1, 0, 1), ef = easeInOut(f);
    // flap
    const fa = a * 180;
    flap.style.setProperty("--fa", fa.toFixed(2) + "deg");
    flap.classList.toggle("inside", fa > 90);
    flap.style.setProperty("--fsi", (0.35 * Math.max(0, Math.cos(fa * Math.PI / 180) + 1) * (fa > 90 ? 1 : 0)).toFixed(3));
    flap.style.setProperty("--fsh", (0.4 * (1 - Math.sin(fa * Math.PI / 180))).toFixed(3));
    // envelope sinks a little as the flap opens, a lot as the card is pulled, then falls away
    const ey = 6 * a + 64 * p + 160 * ef;
    scene.style.setProperty("--ey", cq(ey));
    scene.style.setProperty("--eo", (1 - easeOut(f)).toFixed(3));
    // card: rides inside the envelope, is drawn 113cqw out of it (≈45cqw of real rise), then grows to fill the screen
    const W = scene.clientWidth, Hs = scene.clientHeight, u = W / 100;
    const et = Hs / 2 - 58 * u;                                  // envelope top, as in CSS --et
    const cw0 = 74 * u, ch0 = 104.69 * u;
    const cy0 = et + (56.025 + 3.3 + ey - 160 * ef - 113 * p) * u; // card centre while in / leaving the envelope
    const cw = lerp(cw0, W, ef), ch = lerp(ch0, Hs, ef), cy = lerp(cy0, Hs / 2, ef);
    card.style.setProperty("--cl", ((W - cw) / 2).toFixed(1) + "px");
    card.style.setProperty("--ct", (cy - ch / 2).toFixed(1) + "px");
    card.style.setProperty("--cw", cw.toFixed(1) + "px");
    card.style.setProperty("--ch", ch.toFixed(1) + "px");
    card.style.setProperty("--cr", (-1.6 * Math.sin(p * Math.PI) * (1 - ef)).toFixed(2) + "deg");
    card.style.setProperty("--csh", (0.35 * Math.max(p, ef) * (1 - ef)).toFixed(3));
    scene.classList.toggle("out", p >= 1);
  }

  // ---- a little timeline runner: steps of {q|f, to, d(ms), e, at} played in order ----
  function play(steps, done) {
    stop();
    const run = { i: 0, t0: 0, from: 0, raf: 0 };
    seq = run;
    const next = () => {
      if (seq !== run) return;
      const s = steps[run.i];
      if (!s) { seq = null; if (done) done(); return; }
      run.from = s.k === "f" ? f : q; run.t0 = performance.now();
      if (s.at) s.at();
      run.raf = requestAnimationFrame(tick);
    };
    const tick = (now) => {
      if (seq !== run) return;
      const s = steps[run.i], t = s.d ? clamp((now - run.t0) / s.d, 0, 1) : 1;
      const v = lerp(run.from, s.to, (s.e || easeInOut)(t));
      if (s.k === "f") f = v; else q = v;
      draw();
      if (t < 1) run.raf = requestAnimationFrame(tick); else { run.i++; next(); }
    };
    next();
  }
  function stop() { if (seq) { cancelAnimationFrame(seq.raf); seq = null; } }

  // a hand: lift the corner, hesitate, pull the flap back so it falls open, a small settle
  const flapSteps = () => q >= 1 ? [] : [
    { k: "q", to: Math.max(q, 0.09), d: q < 0.09 ? 380 : 0, e: easeOut, at: () => sound("rustle", 1.2) },
    { k: "q", to: Math.max(q, 0.1), d: 170, e: linear },
    { k: "q", to: 1.012, d: 900 * (1 - Math.max(q, 0.1)) + 150, e: easeInOut },
    { k: "q", to: 1, d: 220, e: easeOut }
  ];
  // pinch the card and pull it out in two tugs, then bring it forward
  const pullSteps = () => {
    const s = [];
    if (q < 1.5) s.push({ k: "q", to: 1.5, d: 700 * (1.5 - Math.max(q, 1)) / 0.5 + 120, e: easeInOut, at: () => sound("rustle", 0.9) },
                        { k: "q", to: 1.5, d: 170 });
    s.push({ k: "q", to: 2, d: 720 * (2 - Math.max(q, 1.5)) / 0.5 + 80, e: easeInOut, at: () => sound("rustle", 0.9) },
           { k: "f", to: 1, d: 1200, e: linear });
    return s;
  };

  function crack() {
    if (cracked) return;
    cracked = true;
    askTilt();
    scene.classList.add("cracked");
    sound("crack");
    if (navigator.vibrate) navigator.vibrate(22);
    crumbs();
  }
  function autoOpen() {
    crack();
    hint.textContent = "";
    if (reduce) { q = 2; f = 1; draw(); finish(); return; }
    play([{ k: "q", to: q, d: 260 }, ...flapSteps(), { k: "q", to: 1, d: 260 }, ...pullSteps()], finish);
  }
  function finish() {
    if (opened) return;
    opened = true;
    scene.classList.add("opened");
    document.body.classList.add("is-open");
    if (navigator.vibrate) navigator.vibrate(10);
    ambient();
  }

  // ---- finger: drag up from the seal to lift the flap, keep dragging to pull the card ----
  let ptr = null;
  hit.addEventListener("pointerdown", (e) => {
    if (opened) return;
    ptr = { id: e.pointerId, y0: e.clientY, x0: e.clientX, q0: q, moved: false, hist: [] };
    hit.setPointerCapture(e.pointerId);
  });
  hit.addEventListener("pointermove", (e) => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dy = e.clientY - ptr.y0;
    if (!ptr.moved && Math.hypot(e.clientX - ptr.x0, dy) < 8) return;
    if (!ptr.moved) { ptr.moved = true; stop(); crack(); hint.textContent = ""; ptr.q0 = q; sound("rustle", 0.8); }
    const w = scene.getBoundingClientRect().width;
    q = clamp(ptr.q0 - dy / (w * 0.55), 0, 2);
    ptr.hist.push([performance.now(), q]); if (ptr.hist.length > 6) ptr.hist.shift();
    draw();
  });
  function release(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    const p = ptr; ptr = null;
    if (!p.moved) { autoOpen(); return; }
    const h = p.hist, v = h.length > 1 ? (h[h.length - 1][1] - h[0][1]) / Math.max(1, h[h.length - 1][0] - h[0][0]) * 1000 : 0;
    if (q > 1.45 || (q > 1.05 && v > 1.2)) play(pullSteps(), finish);
    else if (q > 0.4 || v > 1.2) play([{ k: "q", to: 1, d: 420 * Math.abs(1 - q) + 120, e: easeOut }],
      () => { hint.textContent = "اسحب البطاقة للأعلى"; });
    else play([{ k: "q", to: 0, d: 300, e: easeOut }]);
  }
  hit.addEventListener("pointerup", release);
  hit.addEventListener("pointercancel", release);
  hit.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); autoOpen(); } });

  // ---- the personal pass lives on its own screen ----
  function showPass(on, push) {
    document.body.classList.toggle("view-pass", on);
    window.scrollTo(0, 0);
    if (on && push) try { history.pushState({ pass: 1 }, "", "#pass"); } catch (e) {}
    if (!on) requestAnimationFrame(draw);
  }
  $("#toPass").addEventListener("click", () => showPass(true, true));
  $("#backInvite").addEventListener("click", () => { if (history.state && history.state.pass) history.back(); else showPass(false); });
  addEventListener("popstate", () => showPass(!!(history.state && history.state.pass)));
  try { if (location.hash === "#pass") history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  addEventListener("resize", () => draw());

  $("#replay").addEventListener("click", () => {
    if (document.body.classList.contains("view-pass")) { showPass(false); if (history.state && history.state.pass) history.back(); }
    setTimeout(() => {
      stop();
      opened = false; cracked = false; q = 0; f = 0;
      scene.classList.remove("opened", "cracked", "out");
      document.body.classList.remove("is-open");
      paper.style.transform = "";
      hint.textContent = HINT0;
      draw();
    }, 50);
  });
  draw();

  // ---------- tilt (mouse / phone motion) ----------
  const paper = $("#paper");
  let tiltOn = false;
  function tilt(x, y) { // x,y in -1..1
    if (reduce || !opened) return;
    paper.style.transform = `rotateY(${x * 3.5}deg) rotateX(${-y * 3.5}deg)`;
  }
  card.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = card.getBoundingClientRect();
    tilt(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  });
  card.addEventListener("pointerleave", () => (paper.style.transform = ""));
  function onOrient(e) {
    if (e.gamma == null) return;
    tilt(Math.max(-1, Math.min(1, e.gamma / 25)), Math.max(-1, Math.min(1, (e.beta - 45) / 25)));
  }
  function askTilt() {
    if (tiltOn || reduce) return;
    tiltOn = true;
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === "function") {
      D.requestPermission().then((s) => s === "granted" && addEventListener("deviceorientation", onOrient)).catch(() => {});
    } else if (D) addEventListener("deviceorientation", onOrient);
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
  const golds = ["#e8cf96", "#d4b06a", "#c39a55", "#f3e2b8", "#fff4d8"];
  function crumbs() {
    if (reduce) return;
    const fr = cv.getBoundingClientRect(), wr = $("#waxB").getBoundingClientRect();
    const cx = wr.left + wr.width / 2 - fr.left, cy = wr.top + wr.height * 0.56 - fr.top;
    for (let i = 0; i < 14; i++) {
      parts.push({ x: cx + (Math.random() - 0.5) * wr.width * 0.8, y: cy + (Math.random() - 0.5) * 4,  vx: (Math.random() - 0.5) * 1.6,
        vy: -0.5 - Math.random() * 1.2, g: 0.16, r: 0.6 + Math.random() * 1.3, life: 1, decay: 0.012,
        c: Math.random() < 0.5 ? "#6e1a22" : "#8b2a33", crumb: true });
    }
    loop();
  }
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
