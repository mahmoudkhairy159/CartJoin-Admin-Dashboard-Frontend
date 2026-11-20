#!/usr/bin/env node
/**
 * generate-backend-types.mjs
 *
 * Generates TypeScript from the Laravel backend so the frontend never
 * hand-transcribes enum values or permission keys (plan D11, §9.3).
 *
 *   Modules/<Mod>/App/Enums/*.php   (129 files) -> src/app/domain/enums/*.ts
 *   Modules/<Mod>/config/acl.php    (44 files)  -> src/app/core/authorization/permission-keys.ts
 *
 * Only the admin-surface ACL (`acl.php`) is read. `tenant_acl.php` and
 * `vendor_acl.php` belong to guards this dashboard does not target.
 *
 * Usage:
 *   node scripts/generate-backend-types.mjs [--check]
 *
 * Backend root is always the in-repo checkout:
 *   ./Laravel-Multitenancy-Ecommerce-Single-DB
 * There is no --backend flag, no BACKEND_REPO_PATH, and no sibling-folder fallback.
 *
 *   --check           Verify committed output matches the backend; exit 1 on drift.
 *                     Writes nothing. Use this in CI.
 *
 * Dependency-free: reads files only. No PHP runtime, no npm packages, no shell.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const BACKEND_DIR_NAME = 'Laravel-Multitenancy-Ecommerce-Single-DB';
const BACKEND = join(ROOT, BACKEND_DIR_NAME);

const MODULES_DIR = join(BACKEND, 'Modules');
const ENUM_OUT = join(ROOT, 'src', 'app', 'domain', 'enums');
const PERM_OUT = join(ROOT, 'src', 'app', 'core', 'authorization', 'permission-keys.ts');

const BANNER = `// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
`;

/**
 * Hand-maintained files that live in the generated enums directory but are
 * NOT projections of a `Modules/**\/App/Enums/*.php` scan. The generator
 * neither emits nor deletes them.
 *
 * `return-refund-progress.ts` models a RESOURCE projection: the PHP enum is
 * int-backed, but `Admin\ReturnRequestResource.php:105` serializes
 * `strtolower($this->refund_progress->name)` — lowercased case names, not
 * ints — so codegen cannot reproduce the wire shape.
 */
const HAND_WRITTEN_ENUM_FILES = new Set(['return-refund-progress.ts']);

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function fail(msg) {
  console.error(`\x1b[31merror\x1b[0m  ${msg}`);
  process.exit(1);
}

function listModules() {
  if (!existsSync(MODULES_DIR)) {
    fail(
      `Backend not found at ${BACKEND}\n` +
        `       Place the Laravel checkout at ./${BACKEND_DIR_NAME} (git-ignored).`,
    );
  }
  return readdirSync(MODULES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

/** snake/kebab/dot -> PascalCase */
function pascal(s) {
  return s
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('');
}

/** SCREAMING_SNAKE -> "Title Case", used as a fallback display label. */
function humanize(name) {
  return name
    .toLowerCase()
    .split('_')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

// ---------------------------------------------------------------------------
// PHP enum parsing
// ---------------------------------------------------------------------------

const ENUM_DECL = /^\s*enum\s+([A-Za-z_]\w*)\s*:\s*(int|string)\b/m;
const ENUM_CASE = /^[ \t]*case\s+([A-Za-z_]\w*)\s*=\s*(?:'([^']*)'|"([^"]*)"|(-?\d+))\s*;/gm;

/**
 * Parses a backed PHP enum. Returns null for non-backed (pure) enums and for
 * files that do not declare an enum at all.
 *
 * Handles `enum Name: int`, `enum Name: string`, and `enum Name: int implements X`.
 */
function parseEnum(source, filePath) {
  const decl = source.match(ENUM_DECL);
  if (!decl) return null;

  const [, name, backing] = decl;

  // Scan only the enum body so a `case` inside a match() in label() cannot leak in.
  const bodyStart = source.indexOf('{', decl.index);
  if (bodyStart === -1) return null;
  const body = source.slice(bodyStart);

  const cases = [...body.matchAll(ENUM_CASE)].map(([, caseName, single, dbl, num]) => {
    const raw = single ?? dbl ?? num;
    return { name: caseName, value: backing === 'int' ? Number(raw) : raw };
  });

  if (cases.length === 0) {
    console.warn(
      `\x1b[33mwarn\x1b[0m   ${basename(filePath)}: backed enum with no cases — skipped`,
    );
    return null;
  }

  return { name, backing, cases };
}

function collectEnums(modules) {
  const found = [];
  for (const mod of modules) {
    const dir = join(MODULES_DIR, mod, 'App', 'Enums');
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)
      .filter((f) => f.endsWith('.php'))
      .sort()) {
      const path = join(dir, file);
      const parsed = parseEnum(readFileSync(path, 'utf8'), path);
      if (parsed) found.push({ ...parsed, module: mod, file });
    }
  }
  return found;
}

/**
 * Resolves the exported TS symbol for each enum.
 *
 * Names collide across modules — `Order\PaymentStatus` and `Payment\PaymentStatus`
 * both exist. A flat namespace would silently clobber one, so any name claimed by
 * more than one module is prefixed with its module name.
 */
function resolveSymbols(enums) {
  const byName = new Map();
  for (const e of enums) {
    if (!byName.has(e.name)) byName.set(e.name, []);
    byName.get(e.name).push(e);
  }

  const collisions = [];
  for (const e of enums) {
    if (byName.get(e.name).length > 1) {
      e.symbol = `${pascal(e.module)}${e.name}`;
      if (!collisions.includes(e.name)) collisions.push(e.name);
    } else {
      e.symbol = e.name;
    }
  }
  return collisions;
}

/** PascalCase -> kebab-case file name. */
function fileNameFor(e) {
  return e.symbol
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

function emitEnum(e) {
  const lit = (v) => (e.backing === 'int' ? String(v) : `'${String(v).replace(/'/g, "\\'")}'`);
  const S = e.symbol;

  const members = e.cases.map((c) => `  ${c.name}: ${lit(c.value)},`).join('\n');
  const labels = e.cases.map((c) => `  [${S}.${c.name}]: '${humanize(c.name)}',`).join('\n');

  return `${BANNER}// Source: Modules/${e.module}/App/Enums/${e.file}  (backed by ${e.backing})

export const ${S} = {
${members}
} as const;

export type ${S} = (typeof ${S})[keyof typeof ${S}];

export const ${S}Values: readonly ${S}[] = Object.values(${S});

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ${S}Labels: Record<${S}, string> = {
${labels}
};

export function is${S}(value: unknown): value is ${S} {
  return (${S}Values as readonly unknown[]).includes(value);
}
`;
}

function emitEnumIndex(enums) {
  const lines = enums
    .slice()
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .map((e) => `export * from './${fileNameFor(e)}';`)
    .join('\n');
  return `${BANNER}
${lines}
`;
}

// ---------------------------------------------------------------------------
// ACL permission-key parsing
// ---------------------------------------------------------------------------

const ACL_KEY = /'key'\s*=>\s*'([^']+)'/g;

/**
 * Extracts permission keys from a module's admin `acl.php`.
 *
 * Shape:
 *   'orders' => [
 *     'name' => '…', 'sort' => 100,
 *     'permissions' => [ ['key' => 'orders.show', 'name' => '…'], … ],
 *   ]
 *
 * `'key' => '<value>'` appears only inside permission entries in these files.
 */
function parseAcl(source) {
  return [...source.matchAll(ACL_KEY)].map((m) => m[1]);
}

function collectPermissionKeys(modules) {
  const byModule = new Map();
  for (const mod of modules) {
    const path = join(MODULES_DIR, mod, 'config', 'acl.php');
    if (!existsSync(path)) continue;
    const keys = parseAcl(readFileSync(path, 'utf8'));
    if (keys.length) byModule.set(mod, keys);
  }
  return byModule;
}

function emitPermissionKeys(byModule) {
  const all = [...byModule.values()].flat();
  const unique = [...new Set(all)].sort();
  const duplicates = all.length - unique.length;

  const groups = [...byModule.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mod, keys]) => {
      const body = [...new Set(keys)]
        .sort()
        .map((k) => `  | '${k}'`)
        .join('\n');
      return `  // ${mod}\n${body}`;
    })
    .join('\n');

  return `${BANNER}// ${unique.length} permission keys from ${byModule.size} module acl.php files.
// Admin surface only — tenant_acl.php / vendor_acl.php are out of scope.
${duplicates > 0 ? `// (${duplicates} duplicate declarations collapsed.)\n` : ''}
/**
 * Every permission key the admin guard can hold.
 *
 * Keys are opaque strings. Do NOT parse them — the shape is not uniformly
 * \`resource.action\`: some are multi-segment (\`catalog.products.publish\`,
 * \`payments.transactions.show\`) and some resources are snake_case
 * (\`user_groups.show\`).
 */
export type PermissionKey =
${groups};

export const PERMISSION_KEYS: readonly PermissionKey[] = [
${unique.map((k) => `  '${k}',`).join('\n')}
] as const;

export function isPermissionKey(value: unknown): value is PermissionKey {
  return (PERMISSION_KEYS as readonly unknown[]).includes(value);
}
`;
}

// ---------------------------------------------------------------------------
// write / check
// ---------------------------------------------------------------------------

const pending = [];
const stage = (path, contents) => pending.push({ path, contents });
const rel = (p) => p.replace(ROOT + '\\', '').replace(ROOT + '/', '');

function flush() {
  if (CHECK) {
    const drifted = pending.filter(
      ({ path, contents }) => !existsSync(path) || readFileSync(path, 'utf8') !== contents,
    );
    if (drifted.length) {
      console.error(
        `\x1b[31mdrift\x1b[0m  ${drifted.length} generated file(s) are out of date:\n` +
          drifted.map((d) => `         ${rel(d.path)}`).join('\n') +
          `\n\n       Run: node scripts/generate-backend-types.mjs`,
      );
      process.exit(1);
    }
    console.log(`\x1b[32mok\x1b[0m     ${pending.length} generated files match the backend.`);
    return;
  }

  // Clear stale enum files so a deleted backend enum does not linger.
  // Hand-maintained files (HAND_WRITTEN_ENUM_FILES) survive the reset — read
  // them back into the write queue so they are restored verbatim.
  if (existsSync(ENUM_OUT)) {
    const preserved = [...HAND_WRITTEN_ENUM_FILES]
      .map((name) => join(ENUM_OUT, name))
      .filter((path) => existsSync(path))
      .map((path) => ({ path, contents: readFileSync(path, 'utf8') }));
    rmSync(ENUM_OUT, { recursive: true, force: true });
    pending.push(...preserved);
  }

  for (const { path, contents } of pending) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents, 'utf8');
  }
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

const modules = listModules();

const enums = collectEnums(modules);
if (enums.length === 0)
  fail(
    'No backed enums found. Is Laravel-Multitenancy-Ecommerce-Single-DB checked out in this repo?',
  );

const collisions = resolveSymbols(enums);
for (const e of enums) {
  const fileName = `${fileNameFor(e)}.ts`;
  if (HAND_WRITTEN_ENUM_FILES.has(fileName)) {
    console.warn(
      `\x1b[33mwarn\x1b[0m   ${fileName}: backend enum collides with a hand-maintained file — left untouched`,
    );
    continue;
  }
  stage(join(ENUM_OUT, fileName), emitEnum(e));
}
stage(join(ENUM_OUT, 'index.ts'), emitEnumIndex(enums));

const permsByModule = collectPermissionKeys(modules);
if (permsByModule.size === 0) fail('No acl.php files found.');
stage(PERM_OUT, emitPermissionKeys(permsByModule));

flush();

if (!CHECK) {
  const intCount = enums.filter((e) => e.backing === 'int').length;
  const strCount = enums.filter((e) => e.backing === 'string').length;
  const keyCount = new Set([...permsByModule.values()].flat()).size;

  console.log(`\x1b[32mgenerated\x1b[0m`);
  console.log(`  backend      ${BACKEND}`);
  console.log(
    `  enums        ${enums.length}  (${intCount} int-backed, ${strCount} string-backed)`,
  );
  console.log(`  permissions  ${keyCount} keys from ${permsByModule.size} modules`);
  if (collisions.length) {
    console.log(`  collisions   ${collisions.join(', ')} — emitted with module prefixes`);
  }
}
