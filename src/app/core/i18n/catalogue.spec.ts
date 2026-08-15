import AR from '../../../../public/i18n/ar.json';
import EN from '../../../../public/i18n/en.json';

type Catalogue = { [key: string]: string | Catalogue };

const en = EN as Catalogue;
const ar = AR as Catalogue;

/** Raw source of every non-spec TypeScript file, provided by Vite at build time. */
const sources = import.meta.glob('/src/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function leafKeys(catalogue: Catalogue, prefix = ''): string[] {
  return Object.entries(catalogue).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : leafKeys(value, `${prefix}${key}.`),
  );
}

function lookup(catalogue: Catalogue, key: string): string | Catalogue | undefined {
  return key
    .split('.')
    .reduce<string | Catalogue | undefined>(
      (node, part) => (node && typeof node !== 'string' ? node[part] : undefined),
      catalogue,
    );
}

/** Keys referenced through the pipe, through `instant()`, or as route data. */
function referencedKeys(): string[] {
  const patterns = [
    /'([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_-]+){1,4})'\s*\|\s*translate/g,
    /instant\('([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_-]+){1,4})'\)/g,
    /(?:title|breadcrumb):\s*'([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_-]+){1,4})'/g,
  ];

  const found = new Set<string>();
  for (const [path, source] of Object.entries(sources)) {
    if (path.endsWith('.spec.ts')) {
      continue;
    }

    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) {
        if (match[1]) {
          found.add(match[1]);
        }
      }
    }
  }

  return [...found].sort();
}

describe('translation catalogues', () => {
  it('keeps English and Arabic at exact key parity', () => {
    const english = leafKeys(en).sort();
    const arabic = leafKeys(ar).sort();

    expect(arabic.filter((key) => !english.includes(key))).toEqual([]);
    expect(english.filter((key) => !arabic.includes(key))).toEqual([]);
  });

  it('leaves no Arabic value as untranslated English copy', () => {
    const untranslated = leafKeys(ar).filter((key) => {
      const arabic = lookup(ar, key);
      const english = lookup(en, key);
      // Language names are deliberately identical across both catalogues.
      return (
        typeof arabic === 'string' &&
        arabic === english &&
        !key.startsWith('appearance.language') &&
        /[A-Za-z]{4,}/.test(arabic)
      );
    });

    expect(untranslated).toEqual([]);
  });

  // Regression: `errors.forbidden` is an object (title/message for the 403
  // page). Asking `instant()` for it yields the raw key, so the 403 toast
  // rendered the literal text "errors.forbidden" to the administrator.
  it('resolves every referenced key to a string, never to a nested object', () => {
    const missing: string[] = [];
    const nonLeaf: string[] = [];

    for (const key of referencedKeys()) {
      const value = lookup(en, key);
      if (value === undefined) {
        missing.push(key);
      } else if (typeof value !== 'string') {
        nonLeaf.push(key);
      }
    }

    expect(missing).toEqual([]);
    expect(nonLeaf).toEqual([]);
  });

  it('finds the keys it claims to scan', () => {
    expect(referencedKeys().length).toBeGreaterThan(40);
  });
});
