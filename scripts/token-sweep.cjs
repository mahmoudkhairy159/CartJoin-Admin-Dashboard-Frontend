/* Token sweep codemod: replace exact-match color literals in the global
   Tagus sheets with the custom property that defines the same value.
   - Builds the value -> var() map from every `--name: value;` declaration
     in src/styles.scss + src/styles/_tokens.scss (the definition sites).
   - Skips _tokens.scss and styles.scss :root definition lines themselves.
   - Skips anything inside a dark-theme block: those literals are
     dark-specific values with no light-scope variable equivalent.
   - Never touches component SCSS (features pass design review separately).
   Prints a replacement report. Dry-run by default; pass --write. */
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const WRITE = process.argv.includes('--write');

const defFiles = ['src/styles.scss', 'src/styles/_tokens.scss'];
const targetFiles = [
  'src/styles.scss',
  ...fs.readdirSync('src/styles').map((f) => `src/styles/${f}`),
].filter((f) => !f.endsWith('_tokens.scss'));

const read = (p) => fs.readFileSync(p, 'utf8');

// 1. Build the value -> var map from LIGHT-scope definition sites. Definitions
//    inside dark-theme blocks map dark-specific values (e.g. #1e2227) onto
//    vars that resolve to LIGHT values at usage sites — indexing them broke
//    permanently-dark elements like `.dark-header` (the #1e2227 regression).
const valueToVar = new Map();
for (const f of defFiles) {
  const text = read(f).replace(/\r\n/g, '\n');
  const darkStack = [];
  let buf = '';
  const flush = () => {
    const inDark =
      darkStack.some(Boolean) || /dark-theme/.test(buf.replace(/\/\*[\s\S]*?\*\//g, ''));
    if (!inDark) {
      for (const m of buf.matchAll(/(--[a-zA-Z][a-zA-Z0-9]*)\s*:\s*([^;\n]+)/g)) {
        const name = m[1];
        let value = m[2].trim();
        // Skip derived values (var() references, color-mix, calc).
        if (/var\(|color-mix|calc\(/.test(value)) continue;
        value = value.toLowerCase();
        if (/^#[0-9a-f]{3,8}$/.test(value) && !valueToVar.has(value)) {
          valueToVar.set(value, `var(${name})`);
        }
      }
    }
    buf = '';
  };
  for (const ch of text) {
    if (ch === '{') {
      darkStack.push(/dark-theme/.test(buf.replace(/\/\*[\s\S]*?\*\//g, '')));
      flush();
      continue;
    }
    if (ch === '}') {
      flush();
      darkStack.pop();
      continue;
    }
    if (ch === ';') {
      flush();
      continue;
    }
    buf += ch;
  }
  flush();
}
console.log('light-scope token values indexed:', valueToVar.size);

// 2. Walk each target file with a brace tracker; note dark scope.
let replacements = 0;
const perFile = {};
for (const f of targetFiles) {
  const original = read(f).replace(/\r\n/g, '\n');
  let out = '';
  let i = 0;
  let darkDepth = [];
  let depth = 0;
  // Track selector text preceding each '{' to detect dark scope.
  let selectorBuffer = '';
  const darkStack = [];
  while (i < original.length) {
    const ch = original[i];
    if (ch === '/' && original[i + 1] === '*') {
      const end = original.indexOf('*/', i + 2);
      const comment = original.slice(i, end === -1 ? original.length : end + 2);
      out += rewriteSegment(comment, darkStack.some(Boolean));
      i += comment.length;
      continue;
    }
    if (ch === '{') {
      const isDark = /dark-theme/.test(selectorBuffer.replace(/\/\*[\s\S]*?\*\//g, ''));
      darkStack.push(isDark);
      depth++;
      // Flush the selector text accumulated since the last ; or } — dropping
      // it deleted selectors (the corruption this script once shipped).
      out += rewriteSegment(selectorBuffer, darkStack.some(Boolean)) + ch;
      selectorBuffer = '';
      i++;
      continue;
    }
    if (ch === '}') {
      darkStack.pop();
      depth--;
      out += ch;
      i++;
      continue;
    }
    if (ch === ';') {
      out += rewriteSegment(selectorBuffer + ch, darkStack.some(Boolean));
      selectorBuffer = '';
      i++;
      continue;
    }
    selectorBuffer += ch;
    i++;
  }
  out += rewriteSegment(selectorBuffer, darkStack.some(Boolean));

  function rewriteSegment(segment, inDark) {
    if (inDark) return segment;
    // A definition line (`--name: #value;`) must keep its literal — replacing
    // it with the var it defines would be circular.
    if (/--[a-zA-Z][a-zA-Z0-9]*\s*:/.test(segment)) return segment;
    return segment.replace(/#[0-9a-fA-F]{3,8}\b/g, (hex) => {
      const hit = valueToVar.get(hex.toLowerCase());
      if (!hit) return hex;
      replacements++;
      perFile[f] = (perFile[f] || 0) + 1;
      return hit;
    });
  }

  if (WRITE && out !== original) {
    fs.writeFileSync(f, out);
  }
}

console.log(WRITE ? 'replacements written:' : 'replacements (dry run):', replacements);
Object.entries(perFile).forEach(([f, n]) => console.log(`  ${f}: ${n}`));
