// Witty Bible: the page never turns text into HTML or code. Its policy (index.html: require-trusted-types-for 'script')
// makes the browser refuse any markup, and any script address, that doesn't come through one of these two doors
// ("Trusted Types"). Browsers without them simply get the same checked text.
//   wb-icons: the app's own icons and nothing else (the exact markup of icons.js), and the app's own two scripts;
//   wb-inert: YouVersion's chapter, read in a document apart that never runs or loads anything (main.js, YV.chapter).
import { ICON } from './icons.js';

const OWN_ICONS = new Set(Object.values(ICON));
const OWN_SCRIPTS = new Set(['engine/worker.js', 'sw.js']);        // the search, and the web app's service worker
const policy = (name, rules) => (window.trustedTypes && window.trustedTypes.createPolicy ? window.trustedTypes.createPolicy(name, rules) : rules);

export const ICONS = policy('wb-icons', {
  createHTML: (s) => { if (!OWN_ICONS.has(s)) throw new TypeError("not one of the app's icons"); return s; },
  createScriptURL: (s) => { if (!OWN_SCRIPTS.has(s)) throw new TypeError("not one of the app's scripts"); return s; }
});
export const INERT = policy('wb-inert', {
  createHTML: (s) => String(s),
  createScriptURL: () => { throw new TypeError('no script here'); }
});
export const ownScript = (name) => ICONS.createScriptURL(name);
