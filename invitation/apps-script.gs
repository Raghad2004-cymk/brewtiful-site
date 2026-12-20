/**
 * خادم الدعوات — Google Apps Script مربوط بـ Google Sheet
 * انسخ هذا الملف كامل في: Extensions → Apps Script  (اقرأ README.md)
 *
 * الأعمدة في ورقة "الضيوف":
 * A: الرمز | B: الاسم | C: الجوال | D: المفتاح | E: الجهاز | F: الحالة | G: وقت الدخول | H: الرابط
 */

const SHEET_NAME = 'الضيوف';
const LOCK_TO_FIRST_DEVICE = true; // البطاقة تشتغل على أول جوال يفتحها فقط
const HEADERS = ['الرمز', 'الاسم', 'الجوال', 'المفتاح', 'الجهاز', 'الحالة', 'وقت الدخول', 'الرابط'];
const COL = { id: 1, name: 2, phone: 3, token: 4, device: 5, status: 6, usedAt: 7, link: 8 };
const USED = 'دخل ✓';

// ---------------- API ----------------
function doGet(e) {
  let out;
  try { out = handle_(e.parameter || {}); }
  catch (err) { out = { ok: false, error: 'server' }; console.error(err); }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(p) {
  const action = String(p.action || '');
  if (action === 'open') return open_(p);
  if (action === 'checkin' || action === 'stats') {
    const pinCheck = checkPin_(p.pin);
    if (pinCheck) return pinCheck;
    return action === 'stats' ? stats_() : checkin_(p);
  }
  return { ok: false, error: 'action' };
}

function open_(p) {
  const id = String(p.id || '').toUpperCase(), t = String(p.t || ''), device = String(p.device || '').slice(0, 64);
  if (!id || !t) return { ok: false, error: 'invalid' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_(), row = findRow_(sh, id);
    if (!row) return { ok: false, error: 'invalid' };
    const v = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    if (String(v[COL.token - 1]) !== t) return { ok: false, error: 'invalid' };
    let bound = String(v[COL.device - 1] || '');
    if (!bound && device) { sh.getRange(row, COL.device).setValue(device); bound = device; }
    const used = String(v[COL.status - 1]) === USED;
    const state = used ? 'used' : (LOCK_TO_FIRST_DEVICE && bound !== device ? 'other_device' : 'valid');
    return {
      ok: true, id: id, name: String(v[COL.name - 1]), state: state,
      usedAt: used ? iso_(v[COL.usedAt - 1]) : null,
      code: state === 'other_device' ? '' : id + '-' + t.slice(0, 4).toUpperCase()
    };
  } finally { lock.releaseLock(); }
}

function checkin_(p) {
  const id = String(p.id || '').toUpperCase(), t = String(p.t || '').trim();
  if (!id || t.length < 4) return { ok: false, error: 'invalid' };
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = sheet_(), row = findRow_(sh, id);
    if (!row) return { ok: false, error: 'invalid' };
    const v = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    const token = String(v[COL.token - 1]);
    // full token (QR) or the first 4+ characters (code typed by staff)
    if (!(token === t || token.toUpperCase().indexOf(t.toUpperCase()) === 0)) return { ok: false, error: 'invalid' };
    const name = String(v[COL.name - 1]);
    if (String(v[COL.status - 1]) === USED) return { ok: true, result: 'already', name: name, usedAt: iso_(v[COL.usedAt - 1]) };
    const now = new Date();
    sh.getRange(row, COL.status, 1, 2).setValues([[USED, now]]);
    SpreadsheetApp.flush();
    return { ok: true, result: 'admitted', name: name, usedAt: now.toISOString() };
  } finally { lock.releaseLock(); }
}

function stats_() {
  const sh = sheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: true, total: 0, entered: 0 };
  const vals = sh.getRange(2, 1, n, COL.status).getValues().filter(function (r) { return r[0]; });
  return { ok: true, total: vals.length, entered: vals.filter(function (r) { return r[COL.status - 1] === USED; }).length };
}

// wrong PIN protection: 10 wrong tries → locked 10 minutes
function checkPin_(pin) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pinfails') || 0);
  if (fails >= 10) return { ok: false, error: 'locked' };
  const real = PropertiesService.getScriptProperties().getProperty('STAFF_PIN');
  if (!real || String(pin || '') !== real) {
    cache.put('pinfails', String(fails + 1), 600);
    return { ok: false, error: 'pin' };
  }
  return null;
}

// ---------------- helpers ----------------
function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  }
  return sh;
}
function findRow_(sh, id) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = sh.getRange(2, COL.id, n, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).toUpperCase() === id) return i + 2;
  return 0;
}
function iso_(d) { return d instanceof Date ? d.toISOString() : (d ? String(d) : null); }
function token_() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Math.random() + Date.now());
  for (let i = 0; i < 12; i++) s += abc[(bytes[i] + 256) % abc.length];
  return s;
}

// ---------------- menu for the host ----------------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('الدعوات')
    .addItem('١) تجهيز الورقة', 'setupSheet')
    .addItem('٢) تعيين الرقم السري للأمن', 'setPin')
    .addItem('٣) تعيين رابط صفحة الدعوة', 'setBaseUrl')
    .addItem('٤) توليد روابط الضيوف', 'generateLinks')
    .addSeparator()
    .addItem('فك ارتباط الجهاز للصف المحدد', 'resetDevice')
    .addItem('إلغاء تسجيل الدخول للصف المحدد', 'resetEntry')
    .addToUi();
}

function setupSheet() { sheet_(); SpreadsheetApp.getUi().alert('تم. اكتب أسماء الضيوف في عمود "الاسم" (وجوالاتهم إن حبيت)، ثم اختر "توليد روابط الضيوف".'); }

function setPin() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('الرقم السري لفريق الأمن', 'اكتب رقم سري (٤ أرقام أو أكثر) — يعطى لفريق الاستقبال فقط', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const v = r.getResponseText().trim();
  if (v.length < 4) { ui.alert('الرقم قصير، لازم ٤ خانات أو أكثر'); return; }
  PropertiesService.getScriptProperties().setProperty('STAFF_PIN', v);
  ui.alert('تم حفظ الرقم السري');
}

function setBaseUrl() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('رابط صفحة الدعوة', 'مثال: https://username.github.io/brewtiful-site/invitation/', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  let v = r.getResponseText().trim();
  if (!/^https:\/\//.test(v)) { ui.alert('لازم يبدأ الرابط بـ https://'); return; }
  if (!/\/$/.test(v) && !/\.html$/.test(v)) v += '/';
  PropertiesService.getScriptProperties().setProperty('BASE_URL', v);
  ui.alert('تم حفظ الرابط');
}

function generateLinks() {
  const ui = SpreadsheetApp.getUi();
  const base = PropertiesService.getScriptProperties().getProperty('BASE_URL');
  if (!base) { ui.alert('عيّن رابط صفحة الدعوة أولاً (الخطوة ٣)'); return; }
  const sh = sheet_(), n = sh.getLastRow() - 1;
  if (n < 1) { ui.alert('ما فيه أسماء'); return; }
  const rng = sh.getRange(2, 1, n, HEADERS.length), vals = rng.getValues();
  let maxNum = 0;
  vals.forEach(function (r) { const m = String(r[0]).match(/^G(\d+)$/i); if (m) maxNum = Math.max(maxNum, Number(m[1])); });
  let made = 0;
  vals.forEach(function (r) {
    if (!r[COL.name - 1]) return;
    if (!r[COL.id - 1]) { maxNum++; r[COL.id - 1] = 'G' + ('00' + maxNum).slice(-3); }
    if (!r[COL.token - 1]) { r[COL.token - 1] = token_(); made++; }
    r[COL.link - 1] = base + '?id=' + r[COL.id - 1] + '&t=' + r[COL.token - 1];
  });
  rng.setValues(vals);
  ui.alert('تم توليد ' + made + ' رابط جديد. أرسل لكل ضيف الرابط اللي في صفه فقط.');
}

function selectedRow_() {
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== SHEET_NAME) return 0;
  const r = sh.getActiveRange().getRow();
  return r > 1 ? r : 0;
}
function resetDevice() {
  const row = selectedRow_();
  if (!row) { SpreadsheetApp.getUi().alert('حدد صف الضيف أولاً'); return; }
  sheet_().getRange(row, COL.device).clearContent();
  SpreadsheetApp.getUi().alert('تم. أول جوال يفتح الرابط الآن يصير هو المرتبط بالبطاقة.');
}
function resetEntry() {
  const row = selectedRow_();
  if (!row) { SpreadsheetApp.getUi().alert('حدد صف الضيف أولاً'); return; }
  sheet_().getRange(row, COL.status, 1, 2).clearContent();
  SpreadsheetApp.getUi().alert('تم إلغاء تسجيل الدخول لهذا الضيف.');
}
