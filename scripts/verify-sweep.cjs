/* Prove the token sweep is value-preserving: fully resolve every var() in
   BOTH compiled stylesheets (pre-sweep and swept) against the custom-property
   definitions emitted in the same compiled CSS, then diff. Definitions
   themselves resolve too (their raw values are identical on both sides). */
const fs = require('fs'),
  path = require('path');
const t = process.env.TEMP || 'C:/Users/mahmo/AppData/Local/Temp';
const norm = (p) =>
  fs
    .readFileSync(path.join(t, p), 'utf8')
    .replace(/\s+/g, ' ')
    .replace(/ ?([{}:;,>]) ?/g, '$1')
    .trim();

let before = norm('styles-before.css');
let after = norm('styles-after.css');

// Definitions from the AFTER output; identical roles exist in BEFORE.
const defs = new Map();
for (const m of after.matchAll(/(--[a-zA-Z][a-zA-Z0-9]*)\s*:\s*([^;}]+)/g)) {
  if (!defs.has(m[1])) defs.set(m[1], m[2].trim());
}
console.log('custom properties defined in compiled css:', defs.size);

const resolveAll = (css) => {
  let out = css;
  for (let pass = 0; pass < 8 && /var\(--/.test(out); pass++) {
    out = out.replace(
      /var\(\s*(--[a-zA-Z][a-zA-Z0-9]*)\s*(?:,\s*([^)]*))?\)/g,
      (all, name, fallback) => {
        const v = defs.get(name);
        return v === undefined ? (fallback !== undefined ? fallback : all) : v;
      },
    );
  }
  return out;
};

before = resolveAll(before);
after = resolveAll(after);
console.log(
  'unresolved var() remaining:',
  (before.match(/var\(--/g) || []).length,
  '/',
  (after.match(/var\(--/g) || []).length,
);

if (before === after) {
  console.log('FULLY RESOLVED CSS IDENTICAL — the sweep is provably value-preserving.');
} else {
  console.log('RESOLVED CSS DIFFERS — length', before.length, 'vs', after.length);
  for (let i = 0; i < Math.min(before.length, after.length); i++) {
    if (before[i] !== after[i]) {
      console.log('first diff at', i);
      console.log('BEFORE:', JSON.stringify(before.slice(i - 70, i + 110)));
      console.log('AFTER: ', JSON.stringify(after.slice(i - 70, i + 110)));
      break;
    }
  }
}
