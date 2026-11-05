import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

// Token-level regression check. This complements, not replaces, rendered visual QA.
const source = readFileSync(new URL('../src/styles/_tokens.scss', import.meta.url), 'utf8');
const blocks = [...source.matchAll(/\{([^{}]*)\}/g)].map((m) =>
  Object.fromEntries([...m[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((p) => [p[1], p[2].trim()])),
);
const light = blocks[0];
const dark = { ...light, ...blocks.at(-1) };
const styleRoot = new URL('../src/styles/', import.meta.url);
const globalSheets = [
  new URL('../src/styles.scss', import.meta.url),
  ...readdirSync(styleRoot)
    .filter((name) => name.endsWith('.scss') && name !== '_tokens.scss')
    .map((name) => new URL(name, styleRoot)),
];
for (const sheet of globalSheets) {
  const css = readFileSync(sheet, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(css), `Theme literal outside tokens: ${sheet.pathname}`);
}
function color(value, tokens) {
  if (value.startsWith('var(')) return color(tokens[value.slice(4, -1)], tokens);
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
  if (value.startsWith('rgba(')) return value.slice(5, -1).split(',').map(Number);
  throw new Error(`Unsupported color: ${value}`);
}
function blend(fg, bg) {
  return fg.slice(0, 3).map((v, i) => v * (fg[3] ?? 1) + bg[i] * (1 - (fg[3] ?? 1)));
}
function luminance(rgb) {
  return rgb
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}
function ratio(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
let checks = 0;
const report = [];
for (const [theme, tokens] of Object.entries({ light, dark })) {
  const surfaces = [
    'Canvas',
    'Surface',
    'ElevatedSurface',
    'MutedSurface',
    'TintSurface',
    'RaisedSurface',
  ].map((role) => color(tokens[`--app${role}Color`], tokens));
  const tones = [
    'Positive',
    'Negative',
    'Neutral',
    'Warning',
    'Muted',
    'Info',
    'Progress',
    'Caution',
  ];
  const tinted = tones.flatMap((tone) =>
    surfaces.map((surface) => blend(color(tokens[`--app${tone}SoftColor`], tokens), surface)),
  );
  for (const role of ['Link', 'LinkHover']) {
    const foreground = color(tokens[`--app${role}Color`], tokens);
    const min = Math.min(...[...surfaces, ...tinted].map((surface) => ratio(foreground, surface)));
    assert.ok(min >= 4.5, `${theme} ${role}: ${min.toFixed(2)}:1`);
    checks += surfaces.length + tinted.length;
    report.push(`${theme} ${role} minimum: ${min.toFixed(2)}:1`);
  }
  for (const tone of tones) {
    const foreground = color(tokens[`--app${tone}Color`], tokens);
    const min = Math.min(
      ...surfaces.map((surface) =>
        ratio(foreground, blend(color(tokens[`--app${tone}SoftColor`], tokens), surface)),
      ),
    );
    assert.ok(min >= 4.5, `${theme} ${tone}: ${min.toFixed(2)}:1`);
    checks += surfaces.length;
    report.push(`${theme} ${tone} minimum: ${min.toFixed(2)}:1`);
  }
  for (const role of ['Text', 'MutedText', 'Heading']) {
    const min = Math.min(
      ...surfaces.map((surface) => ratio(color(tokens[`--app${role}Color`], tokens), surface)),
    );
    assert.ok(min >= 4.5, `${theme} ${role}: ${min.toFixed(2)}:1`);
    checks += surfaces.length;
    report.push(`${theme} ${role} minimum: ${min.toFixed(2)}:1`);
  }
  for (const role of ['FocusRing', 'ControlBorder']) {
    const min = Math.min(
      ...surfaces.map((surface) => ratio(color(tokens[`--app${role}Color`], tokens), surface)),
    );
    assert.ok(min >= 3, `${theme} ${role}: ${min.toFixed(2)}:1`);
    checks += surfaces.length;
    report.push(`${theme} ${role} minimum: ${min.toFixed(2)}:1`);
  }
  for (const role of ['AccentFill', 'AccentHoverFill', 'DangerFill']) {
    const contrast = ratio(
      color(tokens[`--app${role}Color`], tokens),
      color(tokens['--appOnPrimaryColor'], tokens),
    );
    assert.ok(contrast >= 4.5, `${theme} ${role}: ${contrast.toFixed(2)}:1`);
    checks++;
    report.push(`${theme} ${role}: ${contrast.toFixed(2)}:1`);
  }
  for (const [fill, foreground] of [
    ['Link', 'MaterialOnPrimary'],
    ['Negative', 'MaterialOnError'],
  ]) {
    const contrast = ratio(
      color(tokens[`--app${fill}Color`], tokens),
      color(tokens[`--app${foreground}Color`], tokens),
    );
    assert.ok(contrast >= 4.5, `${theme} ${foreground}: ${contrast.toFixed(2)}:1`);
    checks++;
    report.push(`${theme} ${foreground}: ${contrast.toFixed(2)}:1`);
  }
}
console.log(report.join('\n'));
console.log(`${checks} WCAG AA token-pair checks passed.`);
