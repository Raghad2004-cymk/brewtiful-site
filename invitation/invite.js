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
  $("#mapBtn").href = C.mapsUrl;

  // ---------- guest from link ----------
  const qs = new URLSearchParams(location.search);
  let gid = (qs.get("id") || "").toUpperCase();
  let tok = qs.get("t") || "";
  if (!gid && API.demo) { gid = "G001"; tok = "demo1234abcd"; }

  // ---------- open sequence ----------
  const card = $("#card");
  let opened = false;

  let audio = null;
  function sound(kind, len) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const ac = audio, t0 = ac.currentTime, dur = kind === "crack" ? 0.09 : (len || 1.3);
      const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (kind === "crack" ? Math.pow(1 - i / d.length, 3) : 1);
      const src = ac.createBufferSource(); src.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = "bandpass";
      f.frequency.value = kind === "crack" ? 2600 : 1400; f.Q.value = kind === "crack" ? 1.2 : 0.6;
      const g = ac.createGain();
      if (kind === "crack") { g.gain.setValueAtTime(0.5, t0); }
      else { // paper rustle: a few soft swells
        g.gain.setValueAtTime(0, t0);
        [0.05, 0.3, 0.6, 0.9].filter((t) => t < dur - 0.3).forEach((t, i) => {
          g.gain.linearRampToValueAtTime(0.11 - i * 0.02, t0 + t + 0.08);
          g.gain.linearRampToValueAtTime(0.015, t0 + t + 0.3);
        });
        g.gain.linearRampToValueAtTime(0, t0 + dur);
      }
      src.connect(f).connect(g).connect(ac.destination); src.start();
    } catch (e) {}
  }

  // ================= doors: opened by hand =================
  // Each flap has an angle th (0 = closed, 180 = laid open). A finger can drag it,
  // or a tap plays a "hand" that lifts the edge, hesitates, pulls, and lets it fall.
  const doorsEl = $("#doors");
  const mk = (side, sign) => ({ el: doorsEl.querySelector(".door." + side), s2: doorsEl.querySelector("." + side + " .s2"),
    sign, th: 0, vel: 0, flex: 0, mode: "idle", t0: 0, rustled: false });
  const D = [mk("right", 1), mk("left", -1)]; // right flap first, like a person would
  let cracked = false, running = 0, lastT = 0;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => 0.5 - Math.cos(Math.PI * x) / 2;

  function apply(d) {
    d.el.style.transform = `rotateY(${d.sign * d.th}deg)`;
    d.s2.style.transform = `rotateY(${d.sign * d.flex}deg)`;
    const k = d.th / 180;
    d.el.style.setProperty("--f", (Math.sin(Math.min(d.th, 90) * Math.PI / 180) * 0.6).toFixed(3));
    d.el.style.setProperty("--b", (0.9 - k * 0.8).toFixed(3));
  }
  function applyCast() {
    const lo = Math.min(D[0].th, D[1].th), hi = Math.max(D[0].th, D[1].th);
    card.style.setProperty("--c0", clamp(Math.sin(hi * Math.PI / 90) * 1.2, 0, 1).toFixed(3));
    card.style.setProperty("--c1", (Math.sin(clamp(hi, 0, 180) * Math.PI / 180) * 0.9).toFixed(3));
  }

  // scripted hand path (ms → degrees)
  function handPath(t) {
    if (t < 380) return 15 * easeOut(t / 380);                      // fingernail lifts the edge
    if (t < 540) return 15 + 2 * ((t - 380) / 160);                 // tiny hesitation
    if (t < 1380) return 17 + 135 * easeInOut((t - 540) / 840);     // pull it across
    return null;                                                     // let go
  }

  function step(now) {
    const dt = Math.min(0.033, (now - (lastT || now)) / 1000 || 0.016);
    lastT = now;
    let active = false;
    for (const d of D) {
      const prev = d.th;
      if (d.mode === "hand") {
        const t = now - d.t0;
        if (t >= 0) {
          if (!d.rustled) { d.rustled = true; sound("rustle", 1.3); }
          const v = handPath(t);
          if (v == null) d.mode = "free"; else d.th = v;
        }
        active = true;
      } else if (d.mode === "drag") {
        d.th += (d.target - d.th) * 0.45;
        active = true;
      } else if (d.mode === "free") {
        // gravity: past upright it falls open, before upright it falls back closed
        const acc = -Math.cos(d.th * Math.PI / 180) * 1500 - d.vel * 1.4;
        d.vel += acc * dt;
        d.th += d.vel * dt;
        if (d.th >= 180) { d.th = 180; d.vel = Math.abs(d.vel) > 60 ? -d.vel * 0.22 : 0; if (!d.vel) { d.mode = "rest"; if (navigator.vibrate) navigator.vibrate(8); } }
        if (d.th <= 0) { d.th = 0; d.vel = Math.abs(d.vel) > 60 ? -d.vel * 0.18 : 0; if (!d.vel) d.mode = "idle"; }
        active = true;
      }
      if (d.mode !== "free") d.vel = (d.th - prev) / dt;
      // paper flex: the pulled edge leads a little while a hand moves it, lags when it falls freely
      const lead = d.mode === "hand" || d.mode === "drag" ? 1 : -0.6;
      const fT = clamp((d.vel / 45) * lead, -8, 8) * (d.th > 0.5 && d.th < 179.5 ? 1 : 0);
      d.flex += (fT - d.flex) * 0.18;
      if (Math.abs(d.flex) > 0.05) active = true;
      apply(d);
    }
    applyCast();
    if (D.every((d) => d.mode === "rest")) finish();
    running = active ? requestAnimationFrame(step) : 0;
    if (!running) lastT = 0;
  }
  const kick = () => { if (!running) running = requestAnimationFrame(step); };

  function crack() {
    if (cracked) return;
    cracked = true;
    askTilt();
    card.classList.add("cracked");
    sound("crack");
    if (navigator.vibrate) navigator.vibrate(22);
    crumbs();
  }
  function autoOpen() {
    crack();
    if (reduce) { D.forEach((d) => { d.th = 180; d.mode = "rest"; apply(d); }); finish(); return; }
    const now = performance.now();
    let delay = 380;
    for (const d of D) {
      if (d.mode === "rest" || d.mode === "drag") continue;
      if (d.th > 100) { d.mode = "free"; continue; }
      d.mode = "hand"; d.rustled = false; d.t0 = now + delay; delay += 560;
    }
    kick();
  }
  function finish() {
    if (opened) return;
    opened = true;
    card.classList.add("opened");
    document.body.classList.add("is-open");
    setTimeout(() => doorsEl.classList.add("gone"), 300);
    ambient();
  }

  // ---- finger ----
  let ptr = null;
  doorsEl.addEventListener("pointerdown", (e) => {
    if (opened) return;
    const r = card.getBoundingClientRect(), half = r.width / 2;
    const d = e.clientX - r.left >= half ? D[0] : D[1];
    if (d.mode === "rest") return;
    crack();
    const edge0 = half * Math.cos(d.th * Math.PI / 180); // where the free edge is now (from its hinge)
    ptr = { id: e.pointerId, d, x0: e.clientX, y0: e.clientY, t: performance.now(), edge0, half, moved: false };
    doorsEl.setPointerCapture(e.pointerId);
  });
  doorsEl.addEventListener("pointermove", (e) => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dx = e.clientX - ptr.x0;
    if (!ptr.moved && Math.hypot(dx, e.clientY - ptr.y0) < 8) return;
    if (!ptr.moved) { ptr.moved = true; ptr.d.mode = "drag"; sound("rustle", 0.8); }
    // the right flap opens by pulling right, the left flap by pulling left
    const edge = ptr.edge0 + (ptr.d.sign > 0 ? -dx : dx) * 1.25;
    ptr.d.target = Math.acos(clamp(edge / ptr.half, -1, 1)) * 180 / Math.PI;
    kick();
  });
  function release(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    const p = ptr; ptr = null;
    if (!p.moved) { autoOpen(); return; }
    p.d.mode = "free";
    // a flick in the opening direction carries it over
    if (p.d.vel > 250 && p.d.th > 35) p.d.vel = Math.max(p.d.vel, 500);
    kick();
  }
  doorsEl.addEventListener("pointerup", release);
  doorsEl.addEventListener("pointercancel", release);
  doorsEl.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); autoOpen(); } });

  $("#replay").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    setTimeout(() => {
      opened = false; cracked = false;
      D.forEach((d) => { d.th = 0; d.vel = 0; d.flex = 0; d.mode = "idle"; apply(d); });
      applyCast();
      doorsEl.classList.remove("gone");
      card.classList.remove("opened", "cracked");
      document.body.classList.remove("is-open");
    }, reduce ? 0 : 500);
  });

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
    const r = card.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    cv.width = r.width * d; cv.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  size(); addEventListener("resize", size);
  const W = () => cv.width / Math.min(2, devicePixelRatio || 1);
  const H = () => cv.height / Math.min(2, devicePixelRatio || 1);
  const golds = ["#e8cf96", "#d4b06a", "#c39a55", "#f3e2b8", "#fff4d8"];
  function crumbs() {
    if (reduce) return;
    const cx = W() / 2, cy = H() * 0.501;
    for (let i = 0; i < 14; i++) {
      parts.push({ x: cx + (Math.random() - 0.5) * 6, y: cy + (Math.random() - 0.5) * W() * 0.18, vx: (Math.random() - 0.5) * 1.6,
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

  // ---------- countdown ----------
  const start = new Date(C.start).getTime(), end = new Date(C.end).getTime();
  function cd() {
    const now = Date.now(), box = $("#countdown");
    if (now >= start) {
      box.classList.add("done");
      box.textContent = now < end ? "الحفل الآن… أهلاً وسهلاً بكم" : "شكراً لمشاركتكم فرحتنا";
      return;
    }
    let s = Math.floor((start - now) / 1000);
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60); s %= 60;
    $("#cdD").textContent = nf.format(d); $("#cdH").textContent = nf.format(h);
    $("#cdM").textContent = nf.format(m); $("#cdS").textContent = nf.format(s);
    setTimeout(cd, 1000 - (now % 1000));
  }
  cd();

  // ---------- calendar ----------
  $("#addCal").addEventListener("click", () => {
    const f = (t) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//invite//AR", "BEGIN:VEVENT",
      "UID:" + start + "-wedding@invite", "DTSTAMP:" + f(Date.now()),
      "DTSTART:" + f(start), "DTEND:" + f(end),
      "SUMMARY:" + C.calendarTitle, "LOCATION:" + C.venueTitle + " " + C.venue, "URL:" + C.mapsUrl,
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + C.calendarTitle, "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    a.download = "wedding.ics";
    document.body.appendChild(a); a.click(); a.remove();
  });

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
