// اتصال الصفحة بالخادم (Google Apps Script) — أو محاكاة محلية في الوضع التجريبي
(function () {
  const cfg = window.INVITE || {};
  const DEMO = !cfg.apiUrl;

  function deviceId() {
    let d = localStorage.getItem("inv_device");
    if (!d) {
      d = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()).replace(/-/g, "");
      localStorage.setItem("inv_device", d);
    }
    return d;
  }

  async function remote(params) {
    const url = cfg.apiUrl + "?" + new URLSearchParams(params).toString();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(url, { signal: ctl.signal, redirect: "follow" });
      return await res.json();
    } catch (e) {
      return { ok: false, error: "network" };
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- وضع تجريبي: قاعدة بيانات في متصفحك فقط ----------
  const DEMO_PIN = "1234";
  function demoDb() {
    let db = JSON.parse(localStorage.getItem("inv_demo_db") || "null");
    if (!db) {
      db = { guests: {
        G001: { name: "ضيف تجريبي", token: "demo1234abcd" },
        G002: { name: "ضيفة تجريبية", token: "demo5678efgh" }
      } };
      localStorage.setItem("inv_demo_db", JSON.stringify(db));
    }
    return db;
  }
  const saveDemo = (db) => localStorage.setItem("inv_demo_db", JSON.stringify(db));
  const tokenOk = (g, t) => g && t && (g.token === t || (t.length >= 4 && g.token.toUpperCase().startsWith(t.toUpperCase())));

  async function demo(p) {
    await new Promise((r) => setTimeout(r, 350));
    const db = demoDb();
    const g = db.guests[(p.id || "").toUpperCase()];
    if (p.action === "open") {
      if (!g || g.token !== p.t) return { ok: false, error: "invalid" };
      if (!g.device) { g.device = p.device; saveDemo(db); }
      const state = g.usedAt ? "used" : g.device !== p.device ? "other_device" : "valid";
      return { ok: true, id: p.id, name: g.name, state, usedAt: g.usedAt || null, code: state === "other_device" ? "" : p.id + "-" + g.token.slice(0, 4).toUpperCase() };
    }
    if (p.action === "reset_demo") { localStorage.removeItem("inv_demo_db"); return { ok: true }; }
    if (p.pin !== DEMO_PIN) return { ok: false, error: "pin" };
    if (p.action === "stats") {
      const all = Object.values(db.guests);
      return { ok: true, total: all.length, entered: all.filter((x) => x.usedAt).length };
    }
    if (p.action === "checkin") {
      if (!tokenOk(g, p.t)) return { ok: false, error: "invalid" };
      if (g.usedAt) return { ok: true, result: "already", name: g.name, usedAt: g.usedAt };
      g.usedAt = new Date().toISOString(); saveDemo(db);
      return { ok: true, result: "admitted", name: g.name, usedAt: g.usedAt };
    }
    return { ok: false, error: "action" };
  }

  const call = (p) => (DEMO ? demo(p) : remote(p));

  window.InviteAPI = {
    demo: DEMO,
    demoPin: DEMO_PIN,
    deviceId,
    open: (id, t) => call({ action: "open", id, t, device: deviceId() }),
    checkin: (id, t, pin) => call({ action: "checkin", id, t, pin }),
    stats: (pin) => call({ action: "stats", pin }),
    resetDemo: () => demo({ action: "reset_demo" })
  };
})();
