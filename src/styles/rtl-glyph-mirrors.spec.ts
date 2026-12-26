import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RTL = readFileSync(join(ROOT, 'src', 'styles', '_rtl.scss'), 'utf8');
const VENDOR = readFileSync(
  join(ROOT, 'node_modules', 'remixicon', 'fonts', 'remixicon.css'),
  'utf8',
);
const SUBSET = readFileSync(join(ROOT, 'src', 'styles', '_remixicon-subset.scss'), 'utf8');

// Match each horizontal glyph to its opposite from the installed Remix Icon set.
const MIRRORS: readonly { from: string; to: string }[] = [
  { from: 'ri-arrow-right-line', to: 'ri-arrow-left-line' },
  { from: 'ri-arrow-left-line', to: 'ri-arrow-right-line' },
  { from: 'ri-arrow-right-s-line', to: 'ri-arrow-left-s-line' },
  { from: 'ri-arrow-left-s-line', to: 'ri-arrow-right-s-line' },
];

describe('RTL glyph mirrors', () => {
  it('loads the mirrors from the dashboard stylesheet', () => {
    const styles = readFileSync(join(ROOT, 'src', 'styles.scss'), 'utf8');
    expect(styles).toMatch(/^@use ['"]\.\/styles\/rtl['"];$/m);
  });

  it.each(MIRRORS)('mirrors $from onto $to under [dir=rtl]', ({ from, to }) => {
    const declared = declaredMirror(from);

    expect(declared, `_rtl.scss declares no mirror for .${from}`).not.toBeNull();
    expect(declared).toBe(vendorCodepoint(to));
  });

  /** A mirror for an icon nothing uses is dead weight, and a sign of a rename. */
  it.each(MIRRORS)('keeps $from in the generated icon subset', ({ from }) => {
    expect(SUBSET).toContain(`.${from}:before`);
  });
});

/** The codepoint `_rtl.scss` swaps in for one class, or `null`. */
function declaredMirror(className: string): string | null {
  const pattern = new RegExp(
    `\\[dir='rtl'\\]\\s+\\.${className}::before\\s*\\{[^}]*content:\\s*'\\\\([0-9a-f]{4})'`,
    'i',
  );

  return RTL.match(pattern)?.[1]?.toLowerCase() ?? null;
}

/** The codepoint the vendor stylesheet gives one class. */
function vendorCodepoint(className: string): string {
  const pattern = new RegExp(
    `^\\.${className}:before \\{ content: "\\\\([0-9a-f]{4})"; \\}$`,
    'im',
  );
  const codepoint = VENDOR.match(pattern)?.[1];

  if (!codepoint) {
    throw new Error(`remixicon.css declares no .${className} — the vendor set changed.`);
  }

  return codepoint.toLowerCase();
}
