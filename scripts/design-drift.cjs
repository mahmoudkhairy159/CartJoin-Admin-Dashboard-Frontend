/* Design-drift + route inventory scan. Writes /design-audit findings to stdout
   as markdown; the orchestrator assembles DRIFT_REPORT.md. Read-only. */
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const read = (p) => fs.readFileSync(p, 'utf8');
const walk = (dir, ext, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, ext, out);
    else if (e.name.endsWith(ext)) out.push(p);
  }
  return out;
};

const rel = (p) => path.relative(root, p).replace(/\\/g, '/');

// ---------- Route inventory ----------
const routeFiles = walk('src/app/features', '.routes.ts').filter((f) => !f.endsWith('.spec.ts'));
const routes = [];
for (const f of routeFiles) {
  const text = read(f);
  const feature = rel(f).split('/')[3] || rel(f).split('/')[2];
  const re = /path:\s*'([^']*)'[\s\S]{0,400}?loadComponent[\s\S]{0,200}?/g;
  let m;
  while ((m = re.exec(text))) {
    const p = m[1];
    let type = 'list';
    if (p === 'new') type = 'create';
    else if (/^:id\/edit$/.test(p)) type = 'edit';
    else if (/^:id(\/|$)/.test(p)) type = 'detail';
    else if (p && !['edit'].includes(p)) type = 'sub:' + p;
    const permMatch = m[0].match(/permission:\s*([A-Z_.]+(?:\.[a-zA-Z]+)?)/);
    routes.push({ feature, path: p, type, permission: permMatch ? permMatch[1] : '' });
  }
}
const topLevel = routes.filter((r) => r.type === 'list').length;
const create = routes.filter((r) => r.type === 'create').length;
const edit = routes.filter((r) => r.type === 'edit').length;
const detail = routes.filter((r) => r.type === 'detail').length;
const subs = routes.filter((r) => r.type.startsWith('sub:')).length;
console.log('## Route inventory (from 54 lazy feature route files)\n');
console.log(
  `Total component routes: ${routes.length} — ${topLevel} lists, ${create} create forms, ${edit} edit forms, ${detail} detail pages, ${subs} nested/sub views.\n`,
);
console.log('| Feature | Path | Type | Permission constant |');
console.log('|---|---|---|---|');
for (const r of routes.filter((r) => r.type !== 'sub:' || 1).slice(0, 400)) {
  const shown = r.type === 'list' ? '/ (list)' : `/${r.path}`;
  console.log(
    `| ${r.feature} | ${shown} | ${r.type.replace('sub:', 'child: ')} | ${r.permission || '—'} |`,
  );
}

// ---------- Drift ----------
console.log('\n## Drift inventory\n');
const scss = walk('src', '.scss').filter((f) => !f.includes('.spec.'));
const html = walk('src/app', '.html');
const ts = walk('src/app', '.ts').filter((f) => !f.endsWith('.spec.ts'));

const count = (list, re) => {
  const perFile = [];
  let total = 0;
  for (const f of list) {
    const text = read(f);
    const hits = (text.match(re) || []).length;
    if (hits) {
      perFile.push([rel(f), hits]);
      total += hits;
    }
  }
  perFile.sort((a, b) => b[1] - a[1]);
  return { total, perFile };
};

const hexRe = /#[0-9a-fA-F]{3,8}\b/g;
const tokenScss = 'src/styles/_tokens.scss';
const hexComponent = count(
  scss.filter(
    (f) =>
      rel(f) !== tokenScss &&
      !f.includes('styles.scss') &&
      !f.startsWith(path.join(root, 'src/styles')),
  ),
  hexRe,
);
const hexGlobal = count(
  scss.filter((f) => f.startsWith(path.join(root, 'src/styles')) && rel(f) !== tokenScss),
  hexRe,
);
console.log(
  `- Hardcoded hex in **component SCSS**: ${hexComponent.total} across ${hexComponent.perFile.length} files`,
);
hexComponent.perFile.slice(0, 8).forEach(([f, n]) => console.log(`  - ${f}: ${n}`));
console.log(
  `- Hardcoded hex in **global partials** (excl. _tokens.scss definitions): ${hexGlobal.total}`,
);
hexGlobal.perFile
  .slice(0, 8)
  .forEach(([f, n]) => console.log(`  - ${rel(path.join(root, f))}: ${n}`));

const rgba = count(
  scss.filter((f) => rel(f) !== tokenScss),
  /rgba?\(|hsla?\(/g,
);
console.log(
  `- rgb()/rgba()/hsl() literals outside tokens: ${rgba.total} (top: ${rgba.perFile
    .slice(0, 5)
    .map(([f, n]) => `${rel(path.join(root, f))}=${n}`)
    .join(', ')})`,
);

const inlineHtml = count(html, /style="|\[style\.|\[style\]/g);
console.log(`- Inline styles in templates: ${inlineHtml.total}`);
inlineHtml.perFile.slice(0, 6).forEach(([f, n]) => console.log(`  - ${rel(f)}: ${n}`));

const rawControls = count(
  html.filter((f) => !f.includes('shared')),
  /<(input|select|textarea)\b(?![^>]*matInput)/g,
);
console.log(
  `- Raw <input>/<select>/<textarea> (non-matInput) in feature templates: ${rawControls.total}`,
);
rawControls.perFile.slice(0, 8).forEach(([f, n]) => console.log(`  - ${rel(f)}: ${n}`));

const importantComp = count(
  scss.filter((f) => !f.startsWith(path.join(root, 'src/styles'))),
  /!important/g,
);
console.log(
  `- !important in component SCSS: ${importantComp.total} across ${importantComp.perFile.length} files`,
);
importantComp.perFile
  .slice(0, 10)
  .forEach(([f, n]) => console.log(`  - ${rel(path.join(root, f))}: ${n}`));

// radius + font-size inventories (component + global non-token)
const radii = {};
const fonts = {};
for (const f of scss.filter((f) => rel(f) !== tokenScss)) {
  const text = read(f);
  for (const m of text.matchAll(/border-radius:\s*([^;\n]+)/g)) {
    const v = m[1].trim();
    radii[v] = (radii[v] || 0) + 1;
  }
  for (const m of text.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) {
    const v = m[1] + m[2];
    fonts[v] = (fonts[v] || 0) + 1;
  }
}
console.log(`- Distinct border-radius values: ${Object.keys(radii).length}`);
Object.entries(radii)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 12)
  .forEach(([v, n]) => console.log(`  - ${v}: ${n}×`));
console.log(`- Distinct font-size values: ${Object.keys(fonts).length}`);
Object.entries(fonts)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 14)
  .forEach(([v, n]) => console.log(`  - ${v}: ${n}×`));

// caption-label stragglers (label element wrapping a mat-label field)
const captionPairs = [];
for (const f of html) {
  const text = read(f);
  const re =
    /<label[^>]*>\s*\{\{[^}]+\}\}\s*(<span>\*<\/span>)?\s*<\/label>\s*\n\s*<mat-form-field/g;
  let m;
  while ((m = re.exec(text))) captionPairs.push(rel(f));
}
console.log(
  `- Caption+mat-form-field adjacent pairs (label anatomy stragglers): ${captionPairs.length}`,
);
captionPairs.slice(0, 10).forEach((f) => console.log(`  - ${f}`));

// external caption + mat-label duplication
const dup = count(html, /<span class="d-block mb-12 fw-semibold gray-color"/g);
console.log(`- Legacy gray caption spans (potential double labels): ${dup.total}`);
dup.perFile.slice(0, 8).forEach(([f, n]) => console.log(`  - ${rel(f)}: ${n}`));
