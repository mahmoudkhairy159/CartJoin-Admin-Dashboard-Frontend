/* Classify the table-format knip.txt findings: referenced by production code,
   referenced only by specs, or truly dead. */
const fs = require('fs');
const path = require('path');
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|html)$/.test(e.name)) out.push(p.replace(/\\/g, '/'));
  }
  return out;
};
const files = walk('src');
const text = fs.readFileSync(process.argv[2] || 'review/after/knip.txt', 'utf8');
const rows = [];
for (const line of text.split('\n')) {
  const m = /^(\w+)\s+(?:type|interface|const|function|enum)\s+(\S+?):(\d+)/.exec(line);
  if (m) rows.push({ name: m[1], file: m[2].replace(/^\.\.\.\//, 'src/') });
}
for (const r of rows) {
  let spec = 0,
    prod = 0;
  for (const f of files) {
    if (f.endsWith(r.file.replace(/\\/g, '/'))) continue;
    const t = fs.readFileSync(f, 'utf8');
    const hits = t.match(new RegExp('\\b' + r.name + '\\b', 'g'));
    if (hits) {
      if (f.includes('.spec.')) spec += hits.length;
      else prod += hits.length;
    }
  }
  console.log((prod ? 'PROD ' + prod : spec ? 'SPEC-ONLY ' + spec : 'DEAD      ') + '  ' + r.name);
}
