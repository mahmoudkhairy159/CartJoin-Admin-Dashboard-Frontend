# AUDIT.md — prioritized findings (Phase 1)

Baseline (all green): lint 0 · tsc 0 · 336 test files / 2,984 tests · production build
~18 s, initial 1.23 MB · zero circular dependencies · generated reports in
`review/before/` (knip, jscpd, madge, style/code counts).

Deep-dive context: `AUDIT-REPORT.md` (architecture/API sweep) and
`design-audit/DRIFT_REPORT.md` + `DESIGN_SPEC.md` (visual pass) remain authoritative for
their areas; this file prioritizes what is still open.

## Resolution status (updated 2026-10-31)

| Item                                   | Status                                                                                                                                                                                                                                                                                                                             | Commit / evidence                         |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| C1 Google Maps key                     | **Owner action** (outside the repo) — rotate in GCP, restrict by referrer                                                                                                                                                                                                                                                          | —                                         |
| H1 apexcharts ×3 chunks                | **Resolved** — one shared lib chunk (949 KB raw / 222 KB transfer) consumed by dashboard + wallet via `app-chart`; reports no longer charts. Residual: esbuild also emits `apexcharts-ssr-esm` (953 KB) + `core-esm` (462 KB) as _unreferenced_ orphan chunks (verified: zero references in dist) — dist bloat only, never fetched | verbose build chunk map                   |
| H2 21 hex literals in Tagus sheets     | Open — belongs to the Tagus→token migration (multi-day)                                                                                                                                                                                                                                                                            | —                                         |
| H3 1,545 jscpd duplicate blocks        | Open — spec-fixture dominated; top production pairs unchanged                                                                                                                                                                                                                                                                      | —                                         |
| M1 dead exports                        | **Resolved** — unused exported types 146 → **0**, unused exports 161 → 124 (remainder = in-file-consumed constants + view barrels, deliberate); 3 unreferenced files deleted; `date-fns` dependency removed                                                                                                                        | db72a48, c4e13f3, `review/after/knip.txt` |
| M2 `::ng-deep` ×34 + `!important` ×433 | Open — Tagus migration scope                                                                                                                                                                                                                                                                                                       | —                                         |
| M3 no coverage                         | **Resolved** — `ng test --configuration coverage` (@vitest/coverage-v8 4.1.10). Baseline: statements 79.68%, branches 69.77%, functions 73.78%, lines 79.46%. No thresholds yet                                                                                                                                                    | eac1c24                                   |
| M4 no axe-core in e2e                  | Open — dev-dep allowance covers `@axe-core/playwright`                                                                                                                                                                                                                                                                             | —                                         |
| M5 quill CSS via load-css              | **Resolved** — moved to the angular.json styles array; byte-identical duplicate `src/styles/styles.scss` deleted                                                                                                                                                                                                                   | 2606461                                   |
| L1 3 legacy stashes                    | **Resolved** — preserved as `archive/stash-{0,1,2}-*` tags, stash list empty                                                                                                                                                                                                                                                       | —                                         |
| L2 `.zcode/plans/` scratch             | Ignored locally (agent scratch)                                                                                                                                                                                                                                                                                                    | —                                         |
| L3 jscpd JSON artifact                 | Kept under `review/before/` as evidence                                                                                                                                                                                                                                                                                            | —                                         |
| L4 inline `?? 100` dropdown defaults   | **Resolved** — `FAQ_CATEGORY_DROPDOWN_PAGE_SIZE` mirrors the existing `TAX_DROPDOWN_PAGE_SIZE`                                                                                                                                                                                                                                     | e7184f5                                   |

## Critical

- **C1. Google Maps key is live in git history.** Removed from source (`environments/`),
  but every historical commit still carries it. Rotate in GCP and restrict by referrer.
  Owner action outside the repo. Effort: S (the rotation itself).

## High

- **H2. 21 hex literals remain in global Tagus sheets** after the value-preserving
  sweep — the residue is rgba tints and dark-scope values with no single-var token.
  The full fix is the documented Tagus→token migration (see `design-audit`), a
  multi-day pass. Effort: L.
- **H3. 1,545 duplicated blocks ≥60 tokens** (jscpd) — dominated by spec fixtures that
  copy row factories per feature and by near-twin detail components. Top true
  positives: `admin-detail` ↔ `tenant-admin-detail` (46 lines, production code),
  `tenant-role-form` ↔ `vendor-role-form` (43 lines). Effort: M per family.

## Medium

- **M2. `::ng-deep` ×34 + `!important` ×433** — concentrated in the vendored Tagus
  sheets theming Material internals; each remaining `::ng-deep` is a deliberate
  override. Fix belongs to the Tagus→token migration (multi-day). Effort: L.
- **M4. No axe-core accessibility runs in e2e** — flows exist; add
  `@axe-core/playwright` per route (dev-dep). Effort: M.
- **M6 (new). Set test coverage thresholds** — coverage now measures; add ratchet
  thresholds (`coverageThresholds`) once a policy is chosen. Baseline in M3 above.
  Effort: S.
- **M7 (new). Prune esbuild's unreferenced apexcharts orphan chunks** — `apexcharts-ssr-esm`
  - `core-esm` (~1.4 MB raw) land in dist on every build but are never referenced
    (verified across all output files). No user-facing cost; prune post-build or via a
    package-exports override if dist size matters. Effort: S.

## Low

- **L5 (new). Pre-existing unhandled rejection in `flash-sale-form.component.spec.ts`** —
  all 4 tests pass, but vitest reports an unhandled Angular-router error (code 4002,
  "cannot match any routes") originating in that file; unrelated to any recent change
  (verified on an isolated run). Fix the spec's navigation/teardown. Effort: S.

## Verified strengths (do not touch)

Zero circular dependencies (madge, 1,316 files) · zero `console.log` in app code ·
zero TODO/FIXME · strict tsc clean · lint 0 · 2,984 unit tests green · all routes lazy
and permission-gated · shared lookups (Tenant/Vendor/Currency) + Name (ID) rendering
· one central API/error interceptor · design tokens + quiet-fill form contract.
