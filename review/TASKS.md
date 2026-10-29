# TASKS.md — pending asks and discovered work

Collected 2026-10-29 via grep sweeps, git state, tool runs (knip/jscpd/madge), and the
existing `design-audit/` + `AUDIT-REPORT.md` findings. Baseline is fully green: lint 0,
tsc 0, 336 test files / 2,984 tests, production build OK (initial 1.23 MB).

## A. Dependency / build health

1. **`quill` was an undeclared runtime dependency** — it existed only as an untracked
   leftover in `node_modules`; the first `npm install` of a new dev tool pruned it and
   broke the production build (`ngx-quill` imports `quill` at runtime).
   Fixed in this pass: declared `quill@^2.0.3` in `dependencies`.
   Evidence: build log `Could not resolve "quill"` before, green after.
2. ** apexcharts ships in three separate lazy chunks** (~953 KB + ~949 KB + ~462 KB raw,
   before compression) — `dashboard`, `reports` and `wallet` each pull their own copy via
   `ng-apexcharts`. Opportunity: a single eager-lite shared chunk or `optimizeChunk`
   grouping. Files: `angular.json` budgets fine; chunks visible in `dist/browser`.
3. `madge@8` declares a `typescript@^5.4.4` peer that conflicts with the repo's TS 6 —
   installed once with `--legacy-peer-deps` for this analysis; it is now removed from
   `package.json` to keep installs green. Re-add only if circular-dep checking needs
   re-running (knip does not cover cycles).

## B. Tool findings (evidence in `review/before/`)

4. **knip — ~20 unused exported types** across feature model/action files (e.g.
   `DashboardWidgetMetrics`, `TenantLocaleNames`, `GeoActionTarget`, `FaqDropdownQuery`,
   `NotificationTransport`…). Safe mechanical cleanup: delete or stop exporting.
   Full list: `review/before/knip.txt`.
5. **jscpd — 1,545 duplicate blocks ≥ 60 tokens** (15.98% of lines by the default 50-token
   run). Largest true positives are cross-feature spec fixtures (wallet/shipments/orders)
   and near-twin detail components (`admin-detail` ↔ `tenant-admin-detail`, 46 lines).
   Full JSON: `review/before/jscpd/jscpd-report.json`.
6. **madge — zero circular dependencies** across 1,316 files. No action.

## C. Code-health counts (dashboard-wide)

7. `!important` ×433 and **hex colors ×473 in SCSS** — almost all inside the vendored
   Tagus global sheets (`styles.scss`, `_ui-kit`, `_utilities`, `_tables`, `_header`,
   `_sidebar`, `_overlays`, `_form`); 21 exact-match literals were already swept to
   tokens (`scripts/token-sweep.cjs`, value-preserving proof in
   `scripts/verify-sweep.cjs`). The rest is the documented long-term Tagus migration.
8. **`::ng-deep` ×34** — concentrated in the Tagus port (Material internals theming);
   each is a deliberate override, listed for the future token migration, not drive-by
   deletable.
9. Inline `[style.]` bindings ×3 (dashboard, report-index, storefront-settings-viewer,
   wallet-overview); `style=` attributes ×0; `console.log` ×0; `: any` ×0 real
   occurrences; TODO/FIXME/HACK ×0.

## D. Repo hygiene

10. **3 stashes** from older sessions (`WIP on master: 32ceffa…` nested-anchor work,
    `698d79c` merge, `f506fa0` neural stats). Contents unknown/untested — inspect,
    then apply or drop. Note: MEMORY.md warns `git stash` itself is unreliable here.
11. `.zcode/plans/plan-session_*.md` — untracked agent scratch file; gitignore or delete.
12. `review/before/jscpd/jscpd-report.json` — generated artifact; keep gitignored going
    forward if the report grows.

## E. Product/UX follow-ups (from the design pass, tracked in `AUDIT-REPORT.md` §6)

13. **Rotate the leaked Google Maps key in GCP** (removed from the repo, still live in
    git history) — owner action, blocked outside the repo.
14. E2E (Playwright) covers login, RBAC, one CRUD flow, 422, and states; add
    axe-core accessibility runs per route (dev-dep allowance covers it).
15. Coverage reporting is not configured (`ng test` has no coverage threshold); enable
    `--code-coverage` with baselines before/after.
