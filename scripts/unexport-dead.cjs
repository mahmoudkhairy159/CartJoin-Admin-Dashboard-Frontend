/* Drop the `export` keyword from knip-flagged declarations that no other file
   references by name. The declarations stay (their files may use them
   internally); only the export surface shrinks. Dry-run prints; pass --write
   to apply. Reads the knip symbols-reporter table format. */
const fs = require('fs');
const path = require('path');
const walk = (dir, ext, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, ext, out);
    else if (e.name.endsWith(ext)) out.push(p.replace(/\\/g, '/'));
  }
  return out;
};

const WRITE = process.argv.includes('--write');
const report = process.argv.find((a, i) => i >= 2 && a !== '--write') || 'review/after/knip.txt';
const allTs = walk('src', '.ts').concat(walk('e2e', '.ts'));
const knip = fs
  .readFileSync(report, 'utf8')
  .split('\n')
  .filter((l) => /^(?:[A-Za-z_$][\w$]*)\s+(?:type|interface|const|function|enum)\s+\S+:\d+/.test(l))
  .map((l) => {
    const m = /^([A-Za-z_$][\w$]*)\s+(?:type|interface|const|function|enum)\s+(\S+?):(\d+)/.exec(l);
    return { name: m[1], file: m[2].replace(/^\.\.\.\//, 'src/') };
  });

let removed = 0;
const touched = new Set();
for (const { name, file } of knip) {
  const declPath = fs.existsSync(file) ? file : file.replace(/\\/g, '/');
  if (!fs.existsSync(declPath)) {
    console.log('NO FILE:', declPath, name);
    continue;
  }
  let external = 0;
  for (const other of allTs) {
    if (other === declPath) continue;
    if (fs.readFileSync(other, 'utf8').match(new RegExp('\\b' + name + '\\b'))) {
      external++;
      break;
    }
  }
  if (external > 0) {
    console.log('SKIP (referenced):', declPath, name);
    continue;
  }
  const text = fs.readFileSync(declPath, 'utf8');
  const declRe = new RegExp('export (interface|type|const|function|enum) ' + name + '\\b');
  if (!declRe.test(text)) {
    console.log('NO DECL MATCH:', declPath, name);
    continue;
  }
  const updated = text.replace(
    new RegExp('export (?=' + '(interface|type|const|function|enum) ' + name + '\\b)'),
    '',
  );
  removed++;
  touched.add(declPath);
  if (WRITE && updated !== text) fs.writeFileSync(declPath, updated);
}
console.log(
  WRITE ? 'exports removed:' : 'exports to remove (dry):',
  removed,
  'across',
  touched.size,
  'files',
);
