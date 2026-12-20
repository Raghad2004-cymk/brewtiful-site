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

  function open() {
    if (opened) return;
    opened = true;
    if (navigator.vibrate) navigator.vibrate([18, 40, 26]);
    askTilt();
    burst();
    card.classList.add("opened");
    document.body.classList.add("is-open");
    setTimeout(() => $("#doors").classList.add("gone"), reduce ? 50 : 2200);
    ambient();
  }
  $("#seal").addEventListener("click", open);
  $("#doors").addEventListener("click", open);
  document.addEventListener("keydown", (e) => { if (!opened && (e.key === "Enter" || e.key === " ")) open(); });

  $("#replay").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    setTimeout(() => {
      opened = false;
      $("#doors").classList.remove("gone");
      card.classList.remove("opened");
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
  function burst() {
    if (reduce) return;
    const cx = W() / 2, cy = H() * 0.5;
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 5.5;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, g: 0.07, r: 1 + Math.random() * 2.4,
        life: 1, decay: 0.007 + Math.random() * 0.012, c: golds[(Math.random() * golds.length) | 0], spark: true });
    }
    for (let i = 0; i < 26; i++) petal(true);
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
    if (data && data.name) { $("#passName").textContent = data.name; $("#toGuest").textContent = "دعوة خاصة لـ " + data.name; $("#toGuest").hidden = false; }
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
