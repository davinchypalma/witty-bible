// Witty Bible: what the page asks of the program it runs in (Windows program, Android app, or a browser: the web app
// for the iPhone, or a plain browser while developing). In the programs the page never goes on the internet: the only
// online request, a chapter of the NIV, NKJV or NLT, is made by the program, to the Witty Bible text server only
// (online.js). The web app makes that same request itself (its page allows the text server and nothing else).
import { safeLink, safeFileName } from './safe.js';
import { TEXT_HOST } from './online.js';

const desktop = window.wittyDesktop;
const android = window.WittyNative;
// the only requests to the text server: a chapter of one of the three Bibles, and (the web app) its FUMS report
const CHAPTER = /^\/v1\/chapter\/(NIV|NKJV|NLT)\/[1-3]?[A-Z]{2,3}\.[1-9][0-9]{0,2}$/;
const SEEN = /^\/v1\/seen\?(t=[A-Za-z0-9_\-.=]{16,2048}&){1,10}d=[A-Za-z0-9_-]{21}&s=[A-Za-z0-9_-]{21}$/;
const IOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let seq = 0;
const pending = new Map();

// Android answers through window.WBAndroid._done(id, json)
window.WBAndroid = window.WBAndroid || {};
window.WBAndroid._done = (id, json) => {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  try { p(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { p({ ok: false, error: String(e) }); }
};
function androidCall(method, ...args) {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    try { android[method](id, ...args); } catch (e) { pending.delete(id); resolve({ ok: false, error: String(e) }); }
  });
}

// What a program hands back for a text server request, brought to one shape: { ok, status, data }. The Android app
// hands the server's answer over as text, read here (JSON.parse makes plain data of it, nothing else).
function answer(r) {
  const ok = !!r && r.ok === true;
  const out = { ok, status: r && Number.isInteger(r.status) ? r.status : 0, data: null };
  if (r && typeof r.error === 'string') out.error = r.error.slice(0, 40);
  if (!ok) return out;
  if (typeof r.text === 'string') { try { out.data = JSON.parse(r.text); } catch (e) { out.data = null; } }
  else if (r.data !== undefined) out.data = r.data;
  return out;
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export const host = {
  kind: desktop ? 'desktop' : android ? 'android' : 'web',

  // GET https://<text server>/v1/chapter/NIV/JHN.3 → { ok, status, data } (data: parsed JSON). The web app also sends
  // API.Bible's count of what is read (/v1/seen, its FUMS rule for web apps); the programs send none.
  async text(path) {
    if (typeof path !== 'string' || !(CHAPTER.test(path) || (SEEN.test(path) && path.length <= 12000))) return { ok: false, status: 0, error: 'bad request' };
    if (desktop || android) {
      if (!CHAPTER.test(path)) return { ok: false, status: 0, error: 'bad request' };
      return answer(desktop ? await desktop.text(path) : await androidCall('text', path));
    }
    try {                                               // the web app (iPhone), and a browser while developing
      // to the text server and nowhere else: a redirection is refused, no cookie or address of the page goes with it
      const r = await fetch('https://' + TEXT_HOST + path, { redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      if (r.status === 204) return { ok: true, status: 204, data: null };
      const body = await r.text();
      if (body.length > 2e6) return { ok: false, status: 0, error: 'too big' };
      let data = null;
      try { data = JSON.parse(body); } catch (e) { data = null; }
      return { ok: r.ok, status: r.status, data: r.ok ? data : null, error: !r.ok && data && typeof data.error === 'string' ? data.error.slice(0, 40) : undefined };
    } catch (e) { return { ok: false, status: 0, error: 'offline' }; }
  },

  // a link opens outside the app (web browser, or the Bible App), and only to the sites safe.js lists;
  // the programs check it again on their side
  open(url) {
    url = safeLink(url);
    if (!url) return;
    if (desktop) desktop.openExternal(url);
    else if (android) android.openUrl(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  },

  async copy(text) {
    if (android) { android.copy(text); return true; }
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back below */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  },

  // the phone's own Share sheet (Android app; iPhone and other browsers that have one)
  canShare: !!android || (!desktop && !!navigator.share),
  share(text) {
    if (android) android.share(text);
    else if (navigator.share) navigator.share({ text }).catch(() => {});
  },

  // Save a text file the person names (export of saved verses) → { ok, name }
  async saveText(name, text) {
    name = safeFileName(name);
    if (desktop) return desktop.saveText(name, text);
    if (android) return androidCall('saveText', name, text);
    // iPhone: the Share sheet saves it to Files (or sends it); a download would only show the text
    const file = typeof File === 'function' ? new File([text], name, { type: 'application/json' }) : null;
    if (IOS && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return { ok: true, name }; } catch (e) { return { ok: false }; }
    }
    download(name, text, 'application/json');
    return { ok: true, name };
  },

  // Pick a text file to read (import) → { ok, text }
  async openText() {
    if (desktop) return desktop.openText();
    if (android) return androidCall('openText');
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = async () => { const f = inp.files[0]; resolve(f ? { ok: true, text: await f.text() } : { ok: false }); };
      inp.click();
    });
  },

  setTheme(theme, colors) {
    if (desktop) desktop.setTheme(theme);
    if (android && android.setBars) android.setBars(colors.bar, colors.nav || colors.bar, colors.dark);
    const meta = document.querySelector('meta[name="theme-color"]');   // the web app: the browser's bar
    if (meta && colors && colors.bar) meta.content = colors.bar;
  },

  ready() { if (android && android.ready) android.ready(); },
  version: (desktop && desktop.version) || (android && android.version && android.version()) || 'dev'
};
