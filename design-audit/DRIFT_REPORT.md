# Design Drift Report — CartJoin Admin Dashboard

Date: 2026-10-28 · Branch: master · Measured by `scripts/design-drift.cjs` (re-run anytime).
Screenshots: `design-audit/before/` (275 captures) and `design-audit/after/` —
`<route>__<width>__<theme>__<dir>__<state>.png`, states: ready / empty / error / loading /
forbidden / validation, widths 375 / 768 / 1024 / 1440, light + dark, LTR + RTL.

## 0. Screen inventory (from the 54 lazy feature route files)

104 component routes: **38 lists, 7 create forms, 7 edit forms, 24 detail pages, 28 nested
views** (reconciliation/risk-alerts/overview screens, redemptions, broadcast, tree, …), plus
the auth subtree (login, forgot-password, verify-code, reset-password, logout), `/forbidden`,
the wildcard not-found, and the dev style guide. Full generated table:
`design-audit/_drift-raw.md` (§ Route inventory). Every route is lazy-loaded and gated by
`permissionGuard` + a generated permission constant; lists render through `app-data-table` +
`app-filter-bar`, detail pages through the `app-detail-page` composition.

## 1. Measured drift

| Category                                               | Count                                                                                                                         | Where                                                                                | Verdict                                                                                                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Hardcoded hex, component SCSS                          | 3 (2 files)                                                                                                                   | product-detail ×2, product-form ×1                                                   | Fix in pass (below)                                                                                                                            |
| Hardcoded hex, global Tagus sheets                     | ~334 + 203 rgb()/rgba()                                                                                                       | `_ui-kit` 230+118, `styles.scss` 164+45, `_form`, `_sidebar`, `_header`, `_overlays` | Known vendored debt; features are clean. Long-term: token sweep, out of this pass                                                              |
| Inline styles in templates                             | 4                                                                                                                             | dashboard, report-index, storefront-settings-viewer, wallet-overview                 | Inspect; mostly width helpers                                                                                                                  |
| Raw `<input>/<select>/<textarea>` in feature templates | 3                                                                                                                             | product-form ×2 (dropzone file inputs), vendor-document-dialog ×1 (file input)       | Legit file inputs                                                                                                                              |
| `!important` in component SCSS                         | ~9 (auth-submit-button ×3, order-detail, invoice-detail, dashboard/wallet stats-box resets, 2 admin/vendor-admin media rules) |                                                                                      | Dedupe candidates (below)                                                                                                                      |
| `!important` in global Tagus sheets                    | ~420                                                                                                                          | vendored                                                                             | Out of scope (documented debt)                                                                                                                 |
| Distinct border-radius values                          | 39 (8px 66×, 10px 51×, 50% 30×, 6px 17×, 30px 16×, 20px 12×…)                                                                 | everywhere                                                                           | Spec §radii consolidates: sm 6 / md 8 / lg 10 / pill 30 / round 50%                                                                            |
| Distinct font-size values                              | 36 (13px 113×, 14px 93×, 12px 60×, 16px 37×, 15px 36×, 18px 31×, 12.5/13.5px…)                                                | everywhere                                                                           | Spec §typography consolidates: 11 / 12 / 13 / 14 (body) / 15 / 16 / 20 / 24                                                                    |
| Caption+mat-form-field adjacency                       | 17 (auth pages, tenant-admin/-branch forms, tenant-settings, tenant-vendor-detail)                                            |                                                                                      | Verified case-by-case: auth pages + picker/error fields are single-label (caption only, no mat-label). No double-label defect found post-sweep |
| Legacy gray caption spans                              | 28                                                                                                                            | static fields, toggles, pickers                                                      | Legitimate captions over non-mat-label controls                                                                                                |

## 2. Defects found by screenshot review (RULE ZERO) and fixed in this pass

Each fix has `before/` and `after/` captures of the same route/viewport/state.

1. **Squeezed KPI tiles** (`wallet__1440__light__ltr__ready.png`, before): the stat-card hint
   rendered inside the label/value/icon row, crushing the text column to one word per line
   next to the icon ("Available" tile — the long hint was unreadable and looked like a copy
   error). Fix: `app-stat-card` renders the hint full-width below the row; text block got
   `min-width: 0`; host + card stretch to equal row heights. Also removed the duplicated
   label on the four wallet tiles (the `app-dashboard-tile` heading already says it).
2. **Coupon basics grid never collapsed on mobile** (`coupons_new__375__light__ltr__ready.png`,
   before): the `--basics` modifier set `repeat(3, 1fr)` unconditionally, overriding the base
   grid's media queries — at 375px the code hint rendered one word per line in a ~90px column.
   Fix: explicit responsive steps inside the modifier (3 → 2 → 1).
3. **Harness defect (meta)**: the capture mock registered its catch-all after `auth/get-info`,
   so the catch-all won and the shell rendered with an empty admin (bare dashboard, minimal
   nav). Fixed by registering the catch-all first; all 275 before-shots were re-taken after
   the fix — the first "bare dashboard" capture was a harness lie, not an app defect.

## 3. Verified non-findings (checked, not broken)

- Auth screens' caption-over-field pattern is single-label by design (documented in
  `login.component.html`); no floating-label duplication.
- `time-field`'s CDK listbox panel is themed through `--mat-menu-container-color` (flips in
  dark) and uses logical properties (RTL-safe).
- Stat-card consumers on dashboard/reports/detail metrics pass real labels; the optional-label
  change only affects screens that opt out.

## 4. Follow-up fixes (same pass)

- **"Computed at —" on wallet**: not a backend gap — `WalletReportingService::platformOverview`
  already returns `as_of`. It was the capture harness returning `[]` for `/wallet/overview`;
  the mock is now enriched (totals + `as_of`), and wallet captures show the populated state.
- **Global-sheet token sweep**: 21 exact-match color literals in `src/styles.scss` +
  `src/styles/*.scss` replaced by their light-scope custom properties
  (`scripts/token-sweep.cjs`, comment-aware dark-scope detection — the dark-theme overrides
  in `_tokens.scss` are not indexed, so permanently-dark elements like `.dark-header` keep
  their literals). Proof: both pre- and post-sweep compiled stylesheets fully resolve to
  **identical CSS** (`scripts/verify-sweep.cjs` — every `var()` substituted from the
  definitions emitted in the same build). Remaining literals are rgba tints and dark-scoped
  values with no single-var equivalent; the `!important` population is intentional MDC
  override mechanics and stays.

## 5. Tooling notes

- `e2e/design-capture.spec.ts` runs one (state, theme, dir, width) combination per invocation
  and needs `test.setTimeout(240_000)` — 25+ routes × (goto + settle) exceed the default
  30s. The mock registration order matters: the catch-all must be registered BEFORE
  `auth/get-info` (Playwright matches handlers last-registered-first); getting this backwards
  silently empties the admin session and every shot renders the bare shell.
