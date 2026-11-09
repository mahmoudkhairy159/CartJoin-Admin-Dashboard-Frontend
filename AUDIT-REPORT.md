# Frontend Audit Report — CartJoin Admin Dashboard

**Date:** 2026-10-28 · **Repo:** `CartJoin-Admin-Dashboard-Frontend` @ `master` (`edf9786`)
**Scope:** full review — duplication, styling, UX/a11y/i18n, code quality, performance, security, API layer.
**Method:** read-only exploration (3 parallel agents + first-hand verification of every headline finding), baseline command runs, and static measurement scripts. The backend contract was verified against the in-repo read-only checkout `Laravel-Multitenancy-Ecommerce-Single-DB/` (per `AGENTS.md` Rule 1); the sibling `CartJoin-Backend` was read only for cross-checking this audit.

---

## 0. Executive summary (calibration)

This is **not** a codebase that needs a rescue refactor. It is an unusually disciplined Angular 22 app: standalone + signals + zoneless + OnPush everywhere, a central API layer with interceptors, 47 shared UI components with essentially zero hand-rolled table/modal/toast duplication, generated enums/permission keys with a passing drift check, 100% en/ar i18n with parity enforcement, and 2,936 passing tests with zero `any`, zero console.log debt, and zero TODOs.

The audit therefore targets the **real** gaps: one security exposure (committed API key), two bundling problems (oversized initial payload, apexcharts duplicated across lazy chunks), two systematic duplication seams (`*-actions.ts` factories, detail-page scaffolding), vendored-stylesheet weight (~41% of global CSS classes unreferenced), missing lint/CI enforcement, line-ending drift, and repo hygiene. Many items from a generic audit checklist (design tokens, shared form/table/dialog components, central HTTP client, typed responses, lazy routes, RTL, a11y) are already in excellent shape and are listed in §4 as explicit non-findings.

---

## 1. Phase 0 baseline (recorded 2026-10-27/28)

| Check         | Command                   | Result                                                                                                                                                                 |
| ------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install       | `npm install`             | ✅ OK (warn: native postinstall scripts of esbuild/lmdb/msgpackr blocked by npm allow-scripts policy; build & tests pass regardless)                                   |
| Format        | `npx prettier --check .`  | ❌ **966 files** fail — cause: CRLF line endings vs Prettier default `lf` (see M2)                                                                                     |
| Codegen drift | `npm run gen:types:check` | ✅ 133 generated files match the backend checkout (0 drift)                                                                                                            |
| Build         | `ng build` (prod)         | ✅ 42.6 s, but ⚠️ **2 template warnings** (NG8102, `banner-detail.component.html:18,102`) and ⚠️ **initial budget warning: 1.32 MB vs 700 kB warn** (error cap 1.5 MB) |
| Tests         | `ng test --watch=false`   | ✅ **332 files / 2,936 tests pass** (88 s)                                                                                                                             |
| Git           | `git status`              | branch `master`; 2 dirty files, both tracked `.claude-flow/` scratch state (see M6)                                                                                    |

**Initial payload composition** (raw, from `dist/`): `styles-*.css` **527,884 B** + eager JS ≈ 606 kB (`chunk-BRpFav0X` 187 kB, `main` 142 kB, `chunk-DqB9LEP8` 103 kB, `chunk-BbEvjtGp` 80 kB, smaller chunks ~91 kB). Lazy graph: 460+ chunks, healthy sizes **except** `chunk-GHSXIJXR` 953 kB, `chunk-DbTq77tu` 949 kB, `chunk-MZPPWRGU` 462 kB — all three contain the apexcharts runtime (see H2).

---

## 2. Findings

Severity: **Critical** = fix before anything else ships · **High** = real cost today · **Medium** = debt worth one focused pass · **Low** = nits.
Effort: S ≤ ½ day · M ≤ 2 days · L > 2 days. Categories: (a) duplication, (b) styling, (c) UX/a11y/i18n, (d) code quality, (e) performance, (f) security, (g) API layer.

### Critical

**C1 — Committed Google Maps API key (f. security).**
`src/environments/environment.ts:15` and `src/environments/environment.development.ts` both committed a real key (now removed from the env files; see commit baa67dd), despite the production file's own comment saying "While it is empty the picker falls back…". Anyone with repo access has the key; git history retains it even after removal.
_Fix:_ rotate the key in GCP (**user action — required**), restrict the replacement by HTTP referrer, empty the committed default, and supply the dev value via a git-ignored local override (the lat/lng fallback already works). Effort **S** + rotation.

### High

**H1 — Initial bundle 1.32 MB, 615 kB over the 700 kB warn budget (e.).**
Driver №1 is the global stylesheet: 16,965 lines of vendored Tagus SCSS (+ 13 eager `@fontsource` CSS entries) compiling to 528 kB raw CSS. Driver №2 is ~606 kB of eager JS (Material + layout + core). Lazy routes are otherwise exemplary.
_Fix:_ prune dead Tagus CSS (M1), then reassess; if still over, trim eager JS (audit `chunk-BRpFav0X` composition) and consider `font-display`/subset audit. Keep budgets as the gate. Effort **M**.

**H2 — apexcharts bundled three times in the lazy graph (e.).**
`chunk-GHSXIJXR.js` (953 kB), `chunk-DbTq77tu.js` (949 kB), `chunk-MZPPWRGU.js` (462 kB) each embed the apexcharts runtime ("apex" markers ×329/×328/×305). ~1.4 MB of duplicated library code across route islands → repeated download cost for users crossing chart-bearing routes and worse caching.
_Fix:_ load charts through one shared lazy wrapper (single `app-chart`-style component or a dedicated `provideCharts`-style entry imported by all chart pages) so the library lands in one shared chunk; verify by build diff. Effort **S/M**.

**H3 — 18 copy-pasted `*-actions.ts` factories, 1,505 lines (a.).**
`features/{banners,brands,categories,geo,tenants,vendors,currencies,faqs×2,taxes,vendor-admins,tenant-admins,users,coupons,tenant-branches,shipping-providers,core×2}/*-actions.ts`. Verified `banner-actions.ts` vs `brand-actions.ts`: identical structure except i18n key prefix and the label field. Common shape: `confirmDelete` (dialog data + `createConfirmAction`) and `toggleActive` (in-flight `togglingId` guard + toast + refetch). ≈60–70 duplicated lines × 18.
_Fix:_ one parameterized `createResourceActions({ i18nPrefix, labelOf, mutations })` in `@shared`; migrate all 18 call sites; delete the old files. Net ≈ −1,100 lines. Effort **M**.

**H4 — Detail-page load scaffolding repeated in 74 files (a.).**
`numericRouteId` + `paramMap → reload()` + `status`/`errorMessage` signals + 404→not-found + refreshing-vs-loading appears across detail pages and detail tabs (~44 pages + related-tab wrappers). There is a shared `ListPageController` for lists but no `DetailPageController` counterpart. Est. 1,500–2,500 lines of repeated shape.
_Fix:_ shared `DetailPageController`/`injectDetailResource()`; migrate incrementally (mechanical, spec-backed). Effort **M/L**.

**H5 — Duplicate route entries (d. — confirmed bug class: dead config).**
`src/app/app.routes.ts`: `banners` at **L468–477 and L537–547**; `flash-sales` at **L478–490 and L548–560**. Verified byte-equivalent. The router matches the first entry, so the later copies are dead config — misleading and a merge-conflict trap.
_Fix:_ delete the later duplicates. Behavior-preserving. Effort **S**.

**H6 — No ESLint anywhere (d.).**
No eslint config, no lint script, no enforcement. Prettier covers formatting only; nothing checks unused imports/variables, component complexity, injection hygiene, or rxjs pitfalls. The repo's quality comes from discipline, not tooling.
_Fix:_ add `angular-eslint` (flat config, typed rules, strict) + `lint`/`lint:fix` scripts; fix violations (expected small given zero-`any` baseline). This is the engagement's only new dev dependency. Effort **S/M**.

**H7 — No CI (d.).**
`.github/` does not exist. Build/test/format/codegen-drift run only on dev machines.
_Fix:_ GitHub Actions: `npm ci` → lint → `gen:types:check` → `ng build` → `ng test --watch=false`. Effort **S**.

### Medium

**M1 — ~41% of global CSS classes are unreferenced (b.).**
Measurement (script over `styles.scss` + `src/styles/*.scss` vs all `.html`/`.ts` under `src/app`): **979 classes defined, 406 with zero references** (excluding `mat-/cdk-/mdc-/ngx-`). Includes whole Tagus demo blocks (alert variants, `accordion-item*`, `NgxEditor*` — the template used ngx-editor; this app uses ngx-quill). Caveat: a subset (~30–50, e.g. `apexcharts-*`) are runtime-generated library classes that must be kept. Global sheets also carry 741 `!important` (overwhelmingly vendored pages) and ~470 raw hex values outside `_tokens.scss`.
_Fix:_ prune with an explicit keep-list for runtime-generated selectors; move surviving hardcoded hex onto `_tokens.scss` values where a token exists. Verify light/dark/RTL via the dev style guide + screenshots. Effort **M**.

**M2 — 966 files fail format check; line endings unmanaged (d.).**
Windows CRLF vs Prettier `lf` default. `.editorconfig` has **no `end_of_line`** and there is no `.gitattributes` — the repo will keep flip-flopping per contributor OS.
_Fix:_ add `end_of_line = lf` to `.editorconfig`, add `.gitattributes` (`* text=auto` + binary exceptions), one-time `git add --renormalize .` + `prettier --write` as an isolated commit. Effort **S** (but a large one-time diff).

**M3 — Four oversized components (d.).**
`wallet-overview.component.ts` 815 · `commission-adjustment-form` 711 · `coupon-form` 689 · `dashboard` 653 lines (dashboard also concentrates widget business logic; 64 injected/readonly fields). Next tier (529/516/480/470) is acceptable.
_Fix:_ extract presentational children + view-model/payload mappers; keep pages thin per house style. Effort **M/L**.

**M4 — Test gaps (c./d.).**
No spec for `status-chip` (109 consumers) or `confirm-dialog`/`confirm-action`; **no e2e at all** (no Playwright/Cypress).
_Fix:_ add the two unit specs (S). E2E: recommend deferring to a follow-up (new dependency + runner setup); note as next step, not in this engagement. Effort **S** (+optional M).

**M5 — `CrudApiService.listDropdown` hardcodes `per_page: 100` (g.).**
Dropdown feeds cap at 100 rows with no caller override; `entity-select` consumers can silently miss records in large tables (e.g. geo cities).
_Fix:_ parameterize page size (default 100) and thread through `entity-select`. Effort **S**.

**M6 — Tracked junk & scratch state (d.).**
Tracked at root: `({` (0-byte), `type` (stray notes file), `findings.md` (65 kB), `progress.md` (36 kB), `task_plan.md` (42 kB), `prompt.md` (14 kB), `MEMORY.md`, `bun.lock` (stale — npm is the declared manager and `package-lock.json` is newer), plus 5 tracked `.claude-flow/` files (including `.tmp` state that dirties the working tree). Untracked-but-local: `relationship-*.log` ×7.
_Fix:_ `git rm` the junk, drop `bun.lock`, untrack `.claude-flow` (already gitignored — stays tracked), delete local logs. Effort **S**.

**M7 — JWT in localStorage (f. — accepted tradeoff; document).**
Single key `admin.auth.credential` (`{token, expiresAt, refreshableUntil}`), centralized in `core/auth/token.storage.ts` per the repo constitution; token never touches code elsewhere; bearer attached only to same-API requests; refresh/replay handled. Residual risk: XSS can exfiltrate the credential; no CSP is configured app-side.
_Fix now:_ document the threat model in REFACTOR.md; consider a CSP meta policy as hardening. _Out of scope (needs backend):_ httpOnly-cookie session variant. Effort **S** (docs).

**M8 — Build warnings NG8102 ×2 (d.).**
`features/banners/pages/banner-detail/banner-detail.component.html:18,102` — redundant `??` on a non-nullable index access.
_Fix:_ adjust typing/expression to express nullability correctly. Effort **S**.

### Low

- **L1** — 8 `.subscribe()` sites without `takeUntilDestroyed`/`take(1)` (all one-shot HTTP calls that self-complete; benign under zoneless): `features/auth/pages/*`, `features/profile/change-password`, `features/profile/devices` (L222–248), `core/i18n/app-paginator-intl.ts` (manual subscription, correctly unsubscribed), `core/notifications/services/notification-transport.ts` (interval with explicit cleanup). Add guards for consistency. Effort **S**.
- **L2** — npm allow-scripts warnings (esbuild/lmdb/msgpackr postinstall blocked): build/tests pass; decide policy (approve in CI or leave). Effort **S**.
- **L3** — 2 template-level `[style.*]` bindings (fine); 5 component SCSS files still contain raw hex. Fold into M1 pass. Effort **S**.
- **L4** — `bun.lock` staleness covered in M6; `relationship-*.log` local-only. Effort **S**.

### Category summary

- **(a) duplication:** H3, H4. Everything else (tables, modals, filters, pagination, toasts, badges, states) is already shared — see §4.
- **(b) styling:** M1 (+L3). Tokens (`_tokens.scss`, WCAG-annotated semantic palette), dark mode, RTL via logical properties are strengths.
- **(c) UX/a11y/i18n:** M4. i18n ≈100% (6,906 keys ×2 locales, parity spec), 1,124 aria attributes, `focus-first-invalid` on 32 forms, 100% mat-table semantics. No gaps worth code change beyond M4.
- **(d) code quality:** H5, H6, H7, M2, M3, M6, M8, L1. Zero `any`, zero console debt, zero TODOs.
- **(e) performance:** H1, H2. Lazy routes everywhere; `ListPageController` cancels superseded requests; no N+1 patterns found.
- **(f) security:** C1, M7. No `X-Tenant-ID` (spec-enforced), 403/404 policies honored, no `innerHTML`/bypassSecurityTrust* usage found in the sampled surfaces; CMS content rendered escaped (spec-asserted).
- **(g) API layer:** no functional mismatch. Envelope `{data, success, statusCode, message?}` unwrap, 3 pagination shapes normalized (incl. the 2 backend `items` outliers), 422 `{errors, message}` → form-control mapping with aliases, 401→renew→single-replay, 429 `Retry-After` honored, async/sync export modes both implemented, toggle-verb irregularities declared per service. Codegen drift: 0 files. Only M5.

---

## 3. Proposed Phase 2 execution (on approval)

Branch `refactor/shared-components` from `master`. One concern per Conventional Commit; gate = prettier + eslint (once present) + `ng build` + `ng test` green after every step.

| #   | Commit                                                                                         | Findings    | Risk                                                 |
| --- | ---------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------- |
| 1   | `chore: remove tracked scratch files, stale bun.lock, .claude-flow state`                      | M6          | none (deletions of non-build files)                  |
| 2   | `build: enforce LF line endings (.editorconfig, .gitattributes) + one-time renormalize/format` | M2          | large diff, isolated commit                          |
| 3   | `security: stop committing the Google Maps key; git-ignored dev override`                      | C1          | needs your key rotation to be effective              |
| 4   | `build: add angular-eslint + lint scripts; fix violations`                                     | H6          | new devDeps                                          |
| 5   | `refactor(shared): createResourceActions factory; migrate 18 features`                         | H3          | medium — behavior identical, specs exist per feature |
| 6   | `refactor(shared): DetailPageController; migrate detail pages`                                 | H4          | medium — incremental, spec-backed                    |
| 7   | `refactor(features): split the 4 oversized components`                                         | M3          | medium                                               |
| 8   | `style: prune dead Tagus SCSS (~370+ classes) with runtime-class keep-list`                    | M1, H1      | visual — verified via style guide + specs            |
| 9   | `perf: single shared lazy chunk for apexcharts`                                                | H2          | low                                                  |
| 10  | `fix(routes): remove duplicate banners/flash-sales entries`                                    | H5          | none                                                 |
| 11  | `refactor(api): parameterize listDropdown page size; teardown guards`                          | M5, L1      | low                                                  |
| 12  | `fix(banners): resolve NG8102 template warnings`                                               | M8          | none                                                 |
| 13  | `test: specs for status-chip + confirm-dialog (+ new shared factories)`                        | M4          | none                                                 |
| 14  | `ci: GitHub Actions (lint → gen:types:check → build → test)`                                   | H7          | none                                                 |
| 15  | `docs: REFACTOR.md + final before/after metrics`                                               | deliverable | none                                                 |

**Decisions I need from you at this gate:**

1. Approve/adjust the order above.
2. C1: confirm you will rotate the GCP key (code change is worthwhile regardless).
3. M2: OK with a one-time whole-repo reformat commit?
4. M6: confirm the deletion list (incl. `MEMORY.md` — kept if it's actively used by your agent workflow).
5. M4: e2e (Playwright) deferred to a follow-up — agreed?

**Metric targets (final report will show before/after):** prettier failures 966 → 0; eslint 0 violations from a standing start; initial bundle ≤ 700 kB warn budget or documented residual; apexcharts shipped once; ≥ 1,500 duplicated lines removed; tests 2,936 → more, 0 failures.

---

## 4. Explicit non-findings (already excellent — do not "fix")

- **Central API layer** (`core/api/api-client.service.ts`, `crud-api.service.ts`, 5 functional interceptors): envelope unwrap, pagination normalization (3 shapes), 422→form mapping (`shared/forms/form-errors.ts` + `async-form-submit.ts`), 401 renew/replay, blob-error passthrough.
- **Shared component library** (47 components): `app-data-table` (77 templates), `app-filter-bar` (59), `app-status-chip` (109), single toast service, confirm/type-to-confirm dialogs, empty/error/not-found/loading states, `ListPageController`, `createCrudRoutes()` (18 features).
- **Generated backend contract**: 132 enum files (463 imports) + `PermissionKey` union (99 files) from the in-repo checkout; drift check green.
- **Routing**: 100% lazy (54 feature route files), permission guards + `*appHasPermission` (89 files), unsaved-changes guard, translated titles.
- **i18n/RTL/dark**: 6,906 keys ×2 locales with parity spec; logical CSS properties (298 usages); pre-paint locale/dir application; theme persistence.
- **A11y**: mat-label discipline, focus-first-invalid, dialog focus traps, aria-live where it matters.
- **Type safety**: `strict` + `strictTemplates` + `noUncheckedIndexedAccess`; zero `any`.

_Audit artifacts:_ measurement scripts were throwaway (not committed). No source files were modified during Phase 0/1; the only file added is this report.
