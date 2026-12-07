// Witty Bible: what comes from outside the app is brought back to what the app expects before it is used: a file of
// saved verses someone imports, what the device kept from last time (it can be damaged), the text server's chapters
// (NIV, NKJV, NLT), the links handed to the web browser, the words typed or shared. Plain functions (no page needed),
// so they can be tried with hostile input: node test/security.mjs

export const LIMITS = {
  saved: 5000,          // saved verses kept
  range: 200,           // verses in one saved passage (the longest chapter, Psalm 119, has 176)
  note: 2000,           // letters in a note
  lists: 20,            // lists a verse is in
  allLists: 200,        // lists in all
  listName: 40,         // letters in a list's name
  recent: 8,            // recent searches kept
  query: 300,           // letters searched
  importChars: 5e6,     // an imported file
  importEntries: 20000, // entries looked at in an imported file
  chapterVerses: 200,   // verses in a chapter from the text server (the longest chapter, Psalm 119, has 176)
  verseChars: 4000,     // letters in one of its verses
  rightsChars: 1000     // letters in a Bible's copyright line
};

// the only places a link may open (in the web browser, or the Bible App): the verse on bible.com, API.Bible, and the
// publishers of the NIV, NKJV and NLT (online.js)
export const LINK_HOSTS = ['www.bible.com', 'api.bible', 'www.biblica.com', 'www.harpercollinschristian.com', 'www.tyndale.com'];

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u2028\u2029]/g;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// a whole number, also when a file gives it as text ("26045"); anything else is not a number
const whole = (v) => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\d{1,9}$/.test(v) ? +v : NaN);

export function cleanText(v, max) {
  return (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '').replace(CONTROL, '').slice(0, max);
}
export function cleanLists(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v.slice(0, 200)) {
    const s = cleanText(x, 200).replace(/\s+/g, ' ').trim().slice(0, LIMITS.listName).trim();
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= LIMITS.lists) break;
  }
  return out;
}
const cleanTime = (v, now) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 4102444800000 ? Math.floor(v) : now);

// One saved passage as the app keeps it, or null: verses a…z of the Bible's `count` verses, a note, lists, when saved.
export function cleanVerse(v, count, now = Date.now()) {
  if (!isObj(v)) return null;
  const a = whole(v.a), z = whole(v.z);
  if (!(a >= 0 && z >= a && z < count && z - a < LIMITS.range)) return null;
  return { a, z, note: cleanText(v.note, LIMITS.note).trim(), lists: cleanLists(v.lists), t: cleanTime(v.t, now) };
}

// The saved verses kept on the device, checked one by one (a damaged entry is left out, the rest is kept).
export function cleanSaved(list, count, now = Date.now()) {
  const out = [], seen = new Set();
  if (!Array.isArray(list)) return out;
  for (const v of list) {
    const c = cleanVerse(v, count, now);
    if (!c || seen.has(c.a + '-' + c.z)) continue;
    seen.add(c.a + '-' + c.z);
    out.push(c);
    if (out.length >= LIMITS.saved) break;
  }
  return capLists(out);
}
// no more lists in all than the app can show at once: the first ones met are kept
function capLists(saved) {
  const names = new Set();
  for (const v of saved) {
    for (const l of v.lists) if (names.size < LIMITS.allLists) names.add(l);
    if (v.lists.some((l) => !names.has(l))) v.lists = v.lists.filter((l) => names.has(l));
  }
  return saved;
}

// A file of saved verses (Export on another device, or from someone else) added to the ones here.
// → { ok, added, saved } ; ok false: not a Witty Bible file. Never throws, whatever the file holds.
export function mergeImport(saved, fileText, count, now = Date.now()) {
  const mine = cleanSaved(saved, count, now);
  if (typeof fileText !== 'string' || fileText.length > LIMITS.importChars) return { ok: false, added: 0, saved: mine };
  let d = null;
  try { d = JSON.parse(fileText); } catch (e) { d = null; }
  if (!isObj(d) || d.kind !== 'saved-verses' || !Array.isArray(d.verses)) return { ok: false, added: 0, saved: mine };
  const at = new Map(mine.map((s) => [s.a + '-' + s.z, s]));
  let added = 0;
  for (const raw of d.verses.slice(0, LIMITS.importEntries)) {
    const v = cleanVerse(raw, count, now);
    if (!v) continue;
    const old = at.get(v.a + '-' + v.z);
    if (old) {                                           // already here: its lists are joined, an empty note is filled
      old.lists = cleanLists([...old.lists, ...v.lists]);
      if (!old.note && v.note) old.note = v.note;
      continue;
    }
    if (mine.length >= LIMITS.saved) continue;
    mine.push(v);
    at.set(v.a + '-' + v.z, v);
    added++;
  }
  capLists(mine);                                        // the lists already here come first: they are the ones kept
  mine.sort((x, y) => y.t - x.t);
  return { ok: true, added, saved: mine };
}

// Settings kept on the device: each one is of its kind and within its limits, or it is the usual value.
export function cleanSettings(raw, defaults, versions) {
  const r = isObj(raw) ? raw : {};
  const pick = (k, allowed) => (own(r, k) && allowed.includes(r[k]) ? r[k] : defaults[k]);
  const flag = (k) => (own(r, k) && typeof r[k] === 'boolean' ? r[k] : defaults[k]);
  const size = own(r, 'size') ? whole(r.size) : NaN;
  return {
    lang: pick('lang', ['auto', 'en', 'fr', 'es']),
    theme: pick('theme', ['auto', 'light', 'dark']),
    size: size >= 15 && size <= 26 ? size : defaults.size,
    version: pick('version', versions),
    red: flag('red'), italics: flag('italics'), headings: flag('headings'), extra: flag('extra'), strong: flag('strong')
  };
}

export function cleanQuery(v) {
  return cleanText(v, 4 * LIMITS.query).replace(/\s+/g, ' ').trim().slice(0, LIMITS.query).trim();
}
export function cleanRecent(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const x of list.slice(0, 50)) {
    const q = typeof x === 'string' ? cleanQuery(x) : '';
    if (q && !out.some((y) => y.toLowerCase() === q.toLowerCase())) out.push(q);
    if (out.length >= LIMITS.recent) break;
  }
  return out;
}
// where the reader is: a chapter of one of the 66 books ({ b, c }), or of one of the other books ({ x, c })
export function cleanRead(v) {
  const usual = { b: 42, c: 3 };
  if (!isObj(v)) return usual;
  const c = whole(v.c);
  if (typeof v.x === 'string') return /^[a-z0-9]{1,12}$/.test(v.x) && c >= 0 && c < 400 ? { x: v.x, c } : usual;
  const b = whole(v.b);
  return b >= 0 && b < 66 && c >= 1 && c <= 150 ? { b, c } : usual;
}

// A link the app may hand to the web browser: https, one of the app's two sites, nothing odd in it. → the link, or null
export function safeLink(url) {
  if (typeof url !== 'string' || url.length > 300 || !/^https:\/\/[a-z0-9.-]+\/[\w\-./]*$/.test(url)) return null;
  let u;
  try { u = new URL(url); } catch (e) { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash || !LINK_HOSTS.includes(u.hostname)) return null;
  return u.href === url ? url : null;
}
// The name of the file of saved verses: letters, digits, spaces, dots and dashes, always .json
export function safeFileName(name) {
  let s = cleanText(name, 200).replace(/[^\w.\- ]/g, '').replace(/^[.\s]+/, '').slice(0, 80);
  s = s.replace(/(\.json)+$/i, '').replace(/[.\s]+$/, '');
  return (s || 'witty-bible-verses') + '.json';
}

// ------------------------------------------------------------------ the text server's chapters (NIV, NKJV, NLT)
// One chapter, as the text server sends it (server/worker.js): { ok, ver, id, verses: [{ n, t, h?, p?, s?, j? }],
// copyright, fums }. → { verses, copyright, fums } with each verse checked, or null when it isn't that chapter.
// A verse's words keep only the app's own marks (<j>, <n>, <i> and line breaks: main.js verseNodes); any other "<"
// becomes "‹", so nothing in them can be taken for a mark.
const MARKS = /<(\/?)([jni])>/g;
export function chapterOf(data, ver, id) {
  if (!isObj(data) || data.ok !== true || data.ver !== ver || data.id !== id || !Array.isArray(data.verses)) return null;
  const verses = [], seen = new Set();
  for (const x of data.verses.slice(0, LIMITS.chapterVerses)) {
    if (!isObj(x)) continue;
    const n = whole(x.n);
    if (!(n >= 1 && n <= LIMITS.chapterVerses) || seen.has(n)) continue;
    const t = typeof x.t === 'string' ? x.t.slice(0, LIMITS.verseChars).replace(CONTROL, '').replace(/\r/g, '')
      .replace(/<(?!\/?[jni]>)/g, '‹') : '';
    const j = whole(x.j);
    if (!t && !(j >= 1 && j < n)) continue;
    seen.add(n);
    const v = { n, t: balanced(t) };
    const h = cleanText(x.h, 300).replace(/\s+/g, ' ').trim();
    if (h) v.h = h;
    if (x.p === 1) v.p = 1;
    if (x.s === 1 || x.s === 2) v.s = x.s;
    if (j >= 1 && j < n) v.j = j;
    verses.push(v);
  }
  if (!verses.length) return null;
  verses.sort((a, b) => a.n - b.n);
  const fums = typeof data.fums === 'string' && /^[A-Za-z0-9_\-.=]{16,2048}$/.test(data.fums) ? data.fums : '';
  return { verses, copyright: cleanText(data.copyright, LIMITS.rightsChars).replace(/\s+/g, ' ').trim(), fums };
}
// marks that close what they open, in order; a stray one is dropped (the page then shows plain words)
function balanced(t) {
  const open = [];
  return t.replace(MARKS, (m, close, k) => {
    if (!close) { if (open.length >= 4) return ''; open.push(k); return m; }
    if (open[open.length - 1] === k) { open.pop(); return m; }
    return '';
  }) + open.reverse().map((k) => `</${k}>`).join('');
}
// The copyright lines the text server sent last, kept on the device: { NIV, NKJV, NLT } → a line, or nothing
export function cleanRights(v) {
  const out = {};
  if (!isObj(v)) return out;
  for (const ver of ['NIV', 'NKJV', 'NLT']) {
    const s = cleanText(v[ver], LIMITS.rightsChars).replace(/\s+/g, ' ').trim();
    if (s) out[ver] = s;
  }
  return out;
}
// The random number API.Bible's count (FUMS) knows this device by, in the web app: 21 letters, digits, - or _
export const anonId = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{21}$/.test(v) ? v : '');
