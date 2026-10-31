# TASKS.md — pending asks and discovered work

Collected 2026-10-29 via grep sweeps, git state, tool runs (knip/jscpd/madge), and the
existing `design-audit/` + `AUDIT-REPORT.md` findings. Baseline is fully green: lint 0,
tsc 0, 336 test files / 2,984 tests, production build OK (initial 1.23 MB).
Updated 2026-10-31 after the cleanup pass (items marked ✅ done).

## A. Dependency / build health

1. ✅ **`quill` was an undeclared runtime dependency** — declared `quill@^2.0.3` in
   `dependencies`; the stylesheet now loads via the angular.json styles array (M5,
   `2606461`).
2. ✅ **apexcharts shipped in three separate lazy chunks** — today the client graph
   carries **one** shared `apexcharts-esm` chunk (949 KB raw / 222 KB transfer) consumed
   by dashboard + wallet through `app-chart`; reports no longer renders charts. esbuild
   still emits two _unreferenced_ orphan chunks (`apexcharts-ssr-esm`, `core-esm`,
   ~1.4 MB raw, zero references in dist — verified) that are never downloaded; see
   AUDIT.md M7 if dist pruning is wanted.
3. `madge@8` declares a `typescript@^5.4.4` peer that conflicts with the repo's TS 6 —
   installed once with `--legacy-peer-deps` for this analysis; it is now removed from
   `package.json` to keep installs green. Re-add only if circular-dep checking needs
   re-running (knip does not cover cycles).

## B. Tool findings (evidence in `review/before/` + `review/after/`)

4. ✅ **knip — dead export surface cleaned** (`db72a48` + `c4e13f3`): unused exported
   types 146 → 0; unused exports 161 → 124 (remainder is in-file-consumed constants
   and view-helper barrels — deliberate, documented); unreferenced `color-select`,
   `tag-select`, `TenantRef` deleted; unused `date-fns` dependency removed.
   Config: `knip.json`; tooling: `scripts/unexport-dead.cjs`,
   `scripts/classify-knip-table.cjs`. Note: knip `--production` is unreliable on this
   Angular graph (false-flags `@angular/router`); use the default run with `knip.json`.
5. **jscpd — 1,545 duplicate blocks ≥ 60 tokens** (15.98% of lines by the default 50-token
   run). Largest true positives are cross-feature spec fixtures (wallet/shipments/orders)
   and near-twin detail components (`admin-detail` ↔ `tenant-admin-detail`, 46 lines).
   Full JSON: `review/before/jscpd/jscpd-report.json`. Open (H3).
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

10. ✅ **3 stashes from older sessions** — inspected, preserved as
    `archive/stash-{0,1,2}-*` tags (recoverable forever), stash list now empty.
11. `.zcode/plans/plan-session_*.md` — untracked agent scratch file; gitignore or delete.
12. `review/before/jscpd/jscpd-report.json` — generated artifact; keep gitignored going
    forward if the report grows.

## E. Product/UX follow-ups (from the design pass, tracked in `AUDIT-REPORT.md` §6)

13. **Rotate the leaked Google Maps key in GCP** (removed from the repo, still live in
    git history) — owner action, blocked outside the repo.
14. E2E (Playwright) covers login, RBAC, one CRUD flow, 422, and states; add
    axe-core accessibility runs per route (dev-dep allowance covers it).
15. ✅ **Coverage reporting configured** (`eac1c24`) — `ng test --configuration coverage`;
    baseline statements 79.68% / branches 69.77% / functions 73.78% / lines 79.46%.
    Thresholds intentionally not set yet (AUDIT.md M6).
16. **(new)** `flash-sale-form.component.spec.ts` emits a pre-existing unhandled
    router rejection (vitest "1 error", tests all pass) — fix the spec's navigation
    teardown (AUDIT.md L5).
