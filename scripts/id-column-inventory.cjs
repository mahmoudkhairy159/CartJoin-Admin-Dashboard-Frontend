/* Inventory: which DataTableColumn configs already carry an ID column. */
const fs = require('fs');
const path = require('path');
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.ts') && !e.name.includes('.spec.')) out.push(p);
  }
  return out;
};
const files = walk('src/app/features').filter((f) =>
  fs.readFileSync(f, 'utf8').includes('DataTableColumn'),
);
const missing = [];
const has = [];
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  (t.includes("key: 'id'") ? has : missing).push(f.split('features').pop());
}
console.log('files referencing DataTableColumn:', files.length);
console.log('WITH id column:', has.length);
console.log('WITHOUT id column:', missing.length);
missing.forEach((f) => console.log('  ' + f));
