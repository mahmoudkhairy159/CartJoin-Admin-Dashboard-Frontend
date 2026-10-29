# AUDIT.md — prioritized findings (Phase 1)

Baseline (all green): lint 0 · tsc 0 · 336 test files / 2,984 tests · production build
~18 s, initial 1.23 MB · zero circular dependencies · generated reports in
`review/before/` (knip, jscpd, madge, style/code counts).

Deep-dive context: `AUDIT-REPORT.md` (architecture/API sweep) and
`design-audit/DRIFT_REPORT.md` + `DESIGN_SPEC.md` (visual pass) remain authoritative for
their areas; this file prioritizes what is still open.

## Critical

- **C1. Google Maps key is live in git history.** Removed from source (`environments/`),
  but every historical commit still carries it. Rotate in GCP and restrict by referrer.
  Owner action outside the repo. Effort: S (the rotation itself).

## High

- **H1. apexcharts duplicated in three lazy chunks** — ~953 KB + ~949 KB + ~462 KB raw
  chunks each embed the library via `ng-apexcharts` (dashboard, reports, wallet).
  Compressed it is ~240 KB ×3 of transfer for users crossing those routes. Fix: route
  the three chart consumers through one shared lazy `app-chart` entry module (already
  exists — `shared/components/chart`) and verify the library lands in one chunk.
  Effort: S/M.
- **H2. 21 hex literals remain in global Tagus sheets** after the value-preserving
  sweep — the residue is rgba tints and dark-scope values with no single-var token.
  The full fix is the documented Tagus→token migration (see `design-audit`), a
  multi-day pass. Effort: L.
- **H3. 1,545 duplicated blocks ≥60 tokens** (jscpd) — dominated by spec fixtures that
  copy row factories per feature and by near-twin detail components. Top true
  positives: `admin-detail` ↔ `tenant-admin-detail` (46 lines, production code),
  `tenant-role-form` ↔ `vendor-role-form` (43 lines). Effort: M per family.

## Medium

- **M1. ~20 unused exported types** (knip `--production`): dead model/interface
  exports across feature model files — delete or stop exporting.
  List: `review/before/knip.txt`. Effort: S.
- **M2. `::ng-deep` ×34 + `!important` ×433** — concentrated in the vendored Tagus
  sheets theming Material internals; each remaining `::ng-deep` is a deliberate
  override. Fix belongs to the Tagus→token migration (multi-day). Effort: L.
- **M3. No coverage measurement** — `ng test` runs without coverage thresholds or
  reports. Enable with baselines. Effort: S.
- **M4. No axe-core accessibility runs in e2e** — flows exist; add
  `@axe-core/playwright` per route (dev-dep). Effort: M.
- **M5. `meta.load-css('../node_modules/quill/dist/quill.snow.css')`** in
  `styles.scss` reaches outside `src` — move to the `styles` array in
  `angular.json` (or node_modules package import) for build robustness. Effort: S.

## Low

- **L1. 3 legacy stashes** with unknown contents (nested-anchor WIP). Inspect, apply
  or drop. Effort: S.
- **L2. `.zcode/plans/` untracked scratch file** — ignore locally.
- **L3. `review/before/jscpd/jscpd-report.json`** is a generated artifact — fine to
  keep, or move to an artifacts path.
- **L4. Two API-service dropdown overrides** (`faq-categories`, `taxes`) still express
  `per_page ?? <feature constant>` defaults of 100 inline instead of a named constant —
  cosmetic consistency only.

## Verified strengths (do not touch)

Zero circular dependencies (madge, 1,316 files) · zero `console.log` in app code ·
zero TODO/FIXME · strict tsc clean · lint 0 · 2,984 unit tests green · all routes lazy
and permission-gated · shared lookups (Tenant/Vendor/Currency) + Name (ID) rendering
· one central API/error interceptor · design tokens + quiet-fill form contract.
