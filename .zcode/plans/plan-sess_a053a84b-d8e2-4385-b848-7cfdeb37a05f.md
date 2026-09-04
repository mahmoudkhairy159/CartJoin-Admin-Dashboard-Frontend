# Rebuild the UI exclusively from the Tagus template

## Inventory findings (confirmed by exploration)

**(a) What's built in `src/app/` today:** A clean Angular 22 foundation — `core/` (api, auth, authorization with generated permission keys, guards, i18n, theme service), `layout/` (dashboard shell, sidebar, header, footer, customizer, page-header, auth-layout), `shared/components/` (data-table, filter-bar, confirm/type-to-confirm/import dialogs, status-chip, empty/error states, entity-select, permission-matrix, auth-card…), and 5 features: auth (5 screens), roles (4), admins (4), profile (3), dashboard placeholder, forbidden, 404. Architecture already matches the plan: **data-driven `NavItem[]` nav with permission filtering exists** (`layout/navigation/nav.config.ts`, filtering in `sidebar.component.ts:261`), and lists already use **server-side `Paginated<T>` paging** via `CrudApiService` (no sorting yet).

**The gap:** the style layer is Tagus-*inspired*, not Tagus. `_tokens.scss` is an invented palette (Inter font, `#2251c9` primary, `#f6f8fb` canvas — comments admit "measured from the Tagus demo"), partials are small hand-written rewrites (21-line `_sidebar.scss` vs Tagus's 2,305 lines), Roboto instead of Open Sans/Raleway, a checkbox-minimal customizer, and a plain h1 page header instead of Tagus's `breadcrumb-card`. Also: **361 empty untracked skeleton dirs** (`src/app/apps|charts|ui-kit|dashboard|…`) mirror the Tagus demo tree and violate plan §2.

**(b) Tagus is itself Angular Material-based** — so "no Material stock look" means porting Tagus's Material overrides (`_ui-kit.scss` 3,089 ln, `_form.scss` 610 ln) and markup patterns, not dropping Material (we keep our mat-table/mat-paginator/MatDialog stack). Key sources: `styles.scss` (5,269 ln — tokens, `.tagus-card`, dropdowns, `.tagus-mat-table`), `_utilities.scss` (1,206), `_sidebar.scss` (2,305, incl. dark/bordered/radius themes + 5 breakpoints), shell in `app/common/`, customizer in `app/customizer-settings/` (8 body-class toggles incl. `dark-theme`, `rtl-enabled`, `card-borderd-theme`), tables in `app/tables/` + `recent-orders`, forms in `app/forms/`, dialogs in `app/ui-kit/dialog/`, auth in `app/authentication/`, errors in `app/common/not-found|internal-error`.

## (c) Feature → Tagus mapping (the scope of this rebuild)

| Our area | Closest Tagus source (`/tagus/src/app/`) | Port |
|---|---|---|
| Shell layout | `app.html` + `styles.scss` root | `.sidebar-area` + `.main-content` structure; `right-sidebar`/`hide-sidebar`/`card-borderd-theme`/`card-border-radius`/`rtl-enabled` shell classes |
| Sidebar | `common/sidebar/` + `_sidebar.scss` | Full `_sidebar.scss` port; Tagus accordion markup (sub-title sections, `mat-expansion-panel` groups, `sidebar-sub-menu` links, `routerLinkActive`) **rebuilt data-driven over our `NavItem[]` + permission filter**; icons stay Remix (flaticon dropped per plan §8.4) |
| Header | `common/header/` | Burger toggle, `.search-box`, language menu (our switcher restyled), profile `.profile-menu-dropdown`. Only elements with real behavior — no dead notifications/email menus |
| Footer | `common/footer/` | One-liner bar |
| Customizer | `customizer-settings/` | Real gear-fab + `settings-sidebar` panel UI wired to our `PreferenceStorage` (dark, sidebar-dark, right-sidebar, hide-sidebar, card-border, card-radius) |
| Page header | `.breadcrumb-card` block (every Tagus page) | Title + `ol.breadcrumb` trail built from route data (replaces plain h1) |
| Data table | `tables/data-table/dt-tasks` + `dashboard/ecommerce/recent-orders` + `_ui-kit.scss` mat-table block | `.tagus-mat-table` look: card header w/ toolbar + menus, `.badge` statuses, product/user cell, `.dot-btn` row menu, paginator — **keep server-side `Paginated<T>` paging, add server-side sorting (mat-sort-header → `sort` query param)** |
| Filter bar | `recent-orders` card header + `forms/` selects | `.search-box` in card header + `.tagus-form-group` selects |
| Forms (roles/admins/profile) | `forms/basic-form/` + `_form.scss` | `.tagus-form-group` (label above + filled field + absolute `ri-*` icon), col grid, selects, textareas; stepper available later |
| Dialogs | `ui-kit/dialog/` (+ form-dialog, big-form-dialog) | MatDialog chrome: `.tagus-card` content, button rows |
| Status chips | `ui-kit/chips/`, `.badge` | `.badge`/chip look driven by generated enum maps |
| Auth screens | `authentication/login|forgot-password|reset-password` | Centered `.tagus-form` card, password visibility toggle, `default-btn` — **drop social buttons and demo copy** (no backend for them) |
| Auth layout | `blank-page` behavior in `app.html` | Our dedicated `AuthLayout` (plan §8.2), styled as Tagus blank |
| Profile | `pages/profile/` (personal-info, stats) + `pages/account/` | Tabbed card layout, personal-info form groups |
| Dashboard placeholder | `pages/blank-page/` + `ecommerce-stats` stat cards | Placeholder composed from stat-card skeletons — **real widgets stay Phase 12** |
| Roles/admins list | `pages/ecommerce-page/products-customers` + data-table chrome (mapping already decided in `prompt.md`) | |
| Roles/admins detail | `pages/profile/` / account header cards | |
| Admin create dialog refs | `projects/p-users/create-user-dialog.html` | |
| Permission matrix | none in Tagus — compose `ui-kit/checkbox` + `ui-kit/expansion` (per plan §8.5) | |
| 404 / 500 / forbidden | `common/not-found`, `common/internal-error` | Markup + SCSS port (no demo photos); 403 composed from the same structure |
| Empty/loading/error states | `pages/blank-page/` + typography utilities | No invented illustrations |

## Implementation steps (sequenced)

1. **Cleanup**: delete the 361 empty skeleton dirs under `src/app/` (untracked, contradict §2); confirm `/tagus` stays git-ignored.
2. **Dependencies**: `npm i ng-apexcharts apexcharts ngx-quill date-fns @fontsource/open-sans @fontsource/raleway` (fonts self-hosted instead of Google CDN). Charts/editor are installed only — no screens wire them until Phases 12/7.
3. **Style layer** (the core swap — adopt Tagus class names verbatim):
   - `src/styles.scss`: port Tagus's mat.theme (azure/blue, Open Sans, density 0), `:root` tokens (`--heraBlueColor #757fef`, `--aareRiverColor`, `--blackColor`, `--paragraphColor`, `--fontSize 15px`, shadows), h1–h6 Raleway scale, body `#f5f5f5`, `.breadcrumb-card`, `.tagus-card`, dropdown panels, `.tagus-mat-table` — minus demo-only rules. Extend (not replace) with `--warningColor/--dangerColor/--infoColor` in a slim `_tokens.scss` per plan §8.1.
   - Port `_utilities.scss`, `_ui-kit.scss`, `_form.scss`, `_sidebar.scss` near-verbatim; **trim only blocks for libs we don't ship** (owl-carousel, timepicker, moment-datepicker specifics, ngx-editor if quill chosen, chart.js). Move our table additions into a `_tables.scss` per §2. Dark/RTL stay as Tagus ships them: `body.dark-theme` / `.rtl-enabled` blocks inside each partial.
   - `ThemeService`/`I18nService` switch from `html.app-theme-dark` to Tagus's `body.dark-theme` / `.rtl-enabled` classes (RTL still driven by language = `ar`, persisted prefs unchanged).
4. **Shell re-skin**: `DashboardLayout` → Tagus `app.html` structure; sidebar markup → Tagus accordion rendered from `NAV_ITEMS` (permission filtering kept); header/footer/customizer/breadcrumb-card per mapping above.
5. **Shared components re-skin**: data-table (`.tagus-mat-table` + **new server-side sorting**: `sort`/`direction` in `ListQuery` → query param, clickable `mat-sort-header`), filter-bar, status-chip (`.badge`), dialogs, empty/error/not-found states, auth-card, skeleton, export-button, entity-select, permission-matrix (checkbox + expansion), avatar-field, language-switcher.
6. **Feature screens re-skin**: auth (5 screens), roles list/form/detail, admins list/form/detail, profile 3 screens, dashboard placeholder, forbidden/404 — per mapping table. All behavior (signals, guards, `*appHasPermission`, 422 mapping, async export) unchanged; only markup/SCSS. New strings added to `en.json`/`ar.json`.
7. **Kitchen-sink route**: `/dev/style-guide` (dev-only) rendering every ported shared component — closes the Phase 2 exit criterion and is the single place to verify light/dark/RTL.
8. **Docs**: update `admin-dashboard-frontend-documentation/features/{auth,roles,admins}.md` where they reference old classes; add `admin-dashboard-frontend-documentation/design-system.md` (port rules, token reference, license note per §8.0 — purchase record stays private, OPEN-7 flagged).

## Guardrails

- `/tagus` never committed or edited; no demo photography/content (no social-login buttons, no flag images, no demo avatars — avatar-field initials instead); drop flaticon (Remix + Material Symbols only).
- No new palette/type/radius/shadow system — only Tagus tokens plus the §8.1 sanctioned extensions.
- Server-side paging/sorting from `Paginated<T>` kept everywhere; no `X-Tenant-ID`; money stays string; permission gating untouched.
- **Phase flag (rule 7)**: this is a redo of Phase 2 (design system) mid-Phase-4 — it re-screens already-built auth/roles/admins/profile surfaces but starts no Phase 5+ features; dashboard widgets remain Phase 12 placeholders.

## Verification

- Update/extend existing Vitest suites for re-skinned components (selectors/class changes).
- Run `ng test`, `ng build` (budgets may need raising per plan D10 if the fuller SCSS warrants), and manually verify the kitchen-sink + key screens in light/dark/RTL on mobile and desktop widths.