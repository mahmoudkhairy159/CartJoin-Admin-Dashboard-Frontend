# Shared UI/UX polish and motion

Applies to the implemented dashboard and every future feature. This is an incremental
presentation refinement: existing Angular templates, signals, permissions, navigation, form
contracts, and services remain the implementation to reuse. Do not paste a parallel component
or add a second styling framework.

## App-wide design audit (2026-09-10)

Inventory: 177 routes, 171 page components in 60 feature folders, 46 shared components, 12
global partials, 151 feature SCSS files. Every screen was scored against its closest Tagus
reference (`styles.scss` table badges / stats box, `_ui-kit.scss` badges + alerts,
`app/tables`, `app/dashboard`, `app/pages/profile`, `app/ui-kit/{badges,alerts,chips}`,
`app/common/header`). The shared layer was structurally sound — every list already composed
`app-entity-card` + `app-filter-bar` + `app-data-table`, every detail `app-detail-page` +
`app-detail-header` + `app-detail-tabs`, every state `app-inline-state`. The defects were
leakage _around_ that layer.

| #   | Finding                                                                                                                                                                                                                                                                                                        | Treatment                                                                                                                                                                                       | Consumers                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A1  | `_tokens.scss` was 36 lines; 342 raw hex literals and 139 `dark-theme` blocks lived in feature SCSS (`#eef0f7` ×47, `#1e2227` ×39, `#ee368c` ×21, `#b1b5c3` ×11 …)                                                                                                                                             | Semantic token set (text, surface, border, radius, shadow, status triad + soft tints) with dark values flipped once under `body.dark-theme`; 723 literal → token substitutions across 136 files | Every feature; the ported Tagus base partials keep their literals verbatim    |
| A2  | Two competing "danger" reds: Bootstrap `--dangerColor` on confirm dialogs / stat tiles vs Tagus pink on action buttons and chips                                                                                                                                                                               | `--appNegativeColor` (Tagus pink) for every status, badge, destructive button and confirm; `--dangerColor` kept for validation copy only                                                        | confirm-dialog, type-to-confirm-dialog, action-button, stat-card, status-chip |
| A3  | `app-status-chip` had success / danger / neutral only, so pending, queued and draft rendered like "completed"; lists hand-rolled pills (`#2ed47e`, status dots)                                                                                                                                                | `warning` and `muted` tones, optional `icon`, `outline` mode; Tagus class names (`delivered` / `outOfStock`) preserved for existing tests                                                       | 103 call sites; invoice PDF readiness migrated                                |
| A4  | 20+ `badge text-bg-light` scope/meta markers ("All tenants") were Bootstrap `#000`-on-white `!important` pills — glaring in dark mode                                                                                                                                                                          | One global restyle in `_list-toolbar.scss` to the muted outline chip; no template churn                                                                                                         | Every cross-tenant list toolbar and enum-label cell                           |
| A5  | 65 list SCSS files each re-declared `__toolbar`, `__filters`, `__actions-group`, `__body.is-refreshing`, their reduced-motion block and the 767 px stack (~2.6 k duplicated lines); `__toolbar`/`__actions-group` already existed globally and `__filters` on `app-filter-bar` was inert (`display: contents`) | Global `[class*='__body'].is-refreshing` + reduced-motion rule; the per-feature copies deleted by pattern                                                                                       | 65 lists                                                                      |
| A6  | 14 detail pages hand-rolled `<table>` markup with local `__table` SCSS — no Tagus chrome, no mobile card collapse, no `app-entity-link` cells                                                                                                                                                                  | `app-data-table` gained `rows` (complete embedded set, no pager) and `rowClass`; every embedded table migrated (order detail first, the remaining twelve pages in the follow-up pass)           | 13 pages, 16 tables                                                           |
| A7  | `app-stat-card` warning tone pointed at a non-existent `--orangeColor` (so warning == danger); `.single-stats-box:hover .icon` inverted colour on a non-actionable card                                                                                                                                        | Tone classes on the tile (`app-stat-card--{success,warning,danger}`) colour the icon well and figure from the status tokens; hover inversion removed                                            | 9 stat-card hosts + 4 hand-written `single-stats-box` pages                   |
| A8  | 28 rules used Tagus `var(--transition)` (500 ms) while the motion layer is 220 ms; 97 ad-hoc `0.2s ease`                                                                                                                                                                                                       | Everything on `var(--app-motion-duration) var(--app-motion-ease)`; color-list hover lift guarded for reduced motion                                                                             | filter-bar pills/chips/search, dot-btn, dl links, all feature hovers          |
| A9  | 40 form-level error rows were `<p class="x__summary" role="alert">` with per-form SCSS; notices re-implemented per page                                                                                                                                                                                        | New `app-alert` (Tagus `ui-kit/alerts` port with the leading-edge rule the auth screens use): tones danger/success/warning/info, title, dismiss, autofocus on danger                            | 30 forms/detail pages migrated; `data-testid` keeps the old class name        |
| A10 | Header search box was a dead Tagus demo control (no handler, no backend global search)                                                                                                                                                                                                                         | `app-nav-search`: jump-to-page over the permission-filtered `NavItem[]` in the active locale, `mat-autocomplete`, Enter navigates to the first hit, `/` focuses from anywhere outside a field   | header                                                                        |
| A12 | Empty/error/not-found glyph was a bare 2 rem icon                                                                                                                                                                                                                                                              | Tagus blank-page tinted icon well (neutral / negative soft tokens), 46ch copy measure                                                                                                           | every `app-inline-state`                                                      |

Not changed on purpose: dashboard hero gradient and one-shot orbit entrance (kept from the
2026-09-05 pass), Material/CDK overlay behaviour, server paging/filter/URL contracts, and the
ported Tagus partials (`_sidebar`, `_header`, `_form`, `_ui-kit`, `_overlays`, `_utilities`),
which keep Tagus's literal values so the port stays diffable against the template.

## Backend adjustments made under this audit

All additive, in the in-repo `Laravel-Multitenancy-Ecommerce-Single-DB/` checkout, matching each
module's existing controller/resource style. `php -l` passes on every touched file; the
backend's PHPUnit suite could not be executed here (no `vendor/` in the checkout). No enum or
ACL key changed, so `npm run gen:types` output is unchanged.

| Plan item                                           | Backend change                                                                                                                                                                       | Frontend integration                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| INV-OPEN-1                                          | `InvoiceFilter::tenantId()`                                                                                                                                                          | `tenantId` filter + chip on the invoices list; Tenant → **Invoices** related tab (`related-detail-tabs.ts`) |
| UG-OPEN-1                                           | `User::userGroups()` (inverse of `UserGroup::users()`), `UserFilter::userGroupId()`, `Admin\UserController::indexFilters()` whitelists it                                            | User-group detail gains a **Users** tab reusing the canonical user list scoped by `userGroupId`             |
| ORDER-OPEN-3                                        | `Admin\OrderController::index` forwards `per_page`, `sortBy`, `sortDirection`                                                                                                        | Orders list: page sizes 15/25/50 and sortable id / order number / grand total / placed at / created at      |
| ORDER-OPEN-4                                        | `tenant {id,name,code}` eager-loaded and serialized on index + show                                                                                                                  | Owning-tenant column/fact reads the embed; `TenantLookup` is the fallback                                   |
| ORDER-OPEN-6 (partial)                              | `coupon_id`, `refunded_total`, `paid_at` serialized (+ model casts)                                                                                                                  | "Paid at" and "Refunded total" facts on the order overview                                                  |
| PAY-OPEN-1                                          | `invoice_id` + `invoice {id, invoice_number}` on `Admin\PaymentResource`; `invoice:id,invoice_number` eager-loaded in `listGlobal`/`findByIdGlobal`                                  | Payments list gains a linked **Invoice** column                                                             |
| BRAND-OPEN-2                                        | `indexWith`/`showWith` add `tenant.translations`                                                                                                                                     | Brand owning-tenant column reads the embed                                                                  |
| NOTIF-OPEN-1                                        | `recipients_count` falls back to the index query's `users_count`                                                                                                                     | Count no longer reads 0 on broadcasts                                                                       |
| OPEN-13                                             | Tenant `indexSelected()` adds `email`, `phone`, `updated_at`                                                                                                                         | Tenant list gains a **Contact** column                                                                      |
| SHIP-OPEN-1, SHIPPROV-OPEN-1, OPEN-15, F005-OPEN-21 | Verified already fixed in the checkout (standard `permission:` alias; `indexWith/showWith => []`; branch columns selected; tenant-admin `showWith` loads tenant/createdBy/updatedBy) | Plan rows closed                                                                                            |

Behaviour changes approved and made on 2026-09-10 (see each feature guide and plan §14.3):
AUDIT-OPEN-1 (`GET /audit-logs/export` streams an `.xlsx`; list uses `app-export-button` sync),
LOYALTY-OPEN-1 (`POST /loyalty/reconciliation` → 202 queued jobs; GET is a read-only preview;
leave guard removed), COMM-OPEN-1 (`metadata.idempotency_key` honoured server-side, replay → 200),
PROD-OPEN-3 (`categories[]` validated and serialised; product form gains a tenant-scoped
category multi-picker).

## Design sources and creative choices

Read-only Tagus references inspected for this pass:

- `tagus/src/styles.scss` — table `.badge` triad (`#00B69B` / `#EE368C` / hera blue), `.single-stats-box`, card radius/shadow.
- `tagus/src/_ui-kit.scss` — `.badge.text-bg-*`, `.alert` tokens and variants.
- `tagus/src/app/ui-kit/{badges,alerts,chips}` — outline badge treatment, alert composition.
- `tagus/src/app/common/header/header.component.html` — `.search-box` chrome reused for the jump-to control.
- `tagus/src/app/pages/profile` and `tagus/src/app/tables` — stats box and mat-table chrome.

Creative choices within the system: the warning tone uses an amber darkened for text on white
(`#b57500`) and Tagus's own `#ffc107` in dark mode; "muted" is `--paragraphColor` at 10%
tint. Both are derivations of tokens Tagus already ships, not new hues. Glass and glow were
not introduced anywhere.

Earlier pass (2026-09-05) — route entrance, stable data rows, bounded button transitions, global
focus ring override, quick-link wrapping and RTL arrows — remains in force.

## Reusable implementation patterns

`src/styles/_motion.scss` supplies the route entrance and timing. Feature components inherit it;
do not add entry animation to every nested card or every fetched row. The legacy
`app-motion-card` class is inert for compatibility with existing templates.

Tokens (`src/styles/_tokens.scss`) — use these roles, never a literal:

```scss
.feature-panel {
  border: 1px solid var(--appBorderColor); // hairline (flips in dark)
  border-radius: var(--appRadiusCard); // 10px cards; Control 8 / Button 5 / Badge 4 / Pill 30
  background: var(--appTintFillColor); // muted fills: Muted / Tint / Control surfaces
  color: var(--appTextColor); // heading: --appHeadingColor
}
.feature-panel__count {
  background: var(--appNeutralSoftColor);
  color: var(--appNeutralColor);
}
.feature-panel__bad {
  color: var(--appNegativeColor);
} // never --dangerColor for status
.feature-panel__warn {
  background: var(--appWarningSoftColor);
  color: var(--appWarningColor);
}
```

Status: `<app-status-chip [value]="row.status" [labelMap]="labels()" variant="warning" icon="ri-time-line" />`;
scope markers: `<app-status-chip value="all" [labelMap]="…" variant="muted" [outline]="true" />`
or the existing `badge text-bg-light` span (restyled globally).

Feedback: `<app-alert tone="danger">{{ summary | translate }}</app-alert>` above a form;
`tone="warning"` with `[title]` for an outcome-unknown state; `tone="info"` for a standing notice.

Embedded complete sets: `<app-data-table [rows]="items()" [columns]="itemColumns()" [compact]="true">`
with `appDataTableCell` templates — never hand-roll `<table>` for a show resource's array.

For an actual navigable card using an existing Tagus surface (place in its component SCSS):

```scss
.feature-link {
  transition:
    background-color var(--app-motion-duration) var(--app-motion-ease),
    border-color var(--app-motion-duration) var(--app-motion-ease),
    transform var(--app-motion-duration) var(--app-motion-ease);
}
.feature-link:focus-visible {
  border-color: var(--heraBlueColor);
  background: var(--appElevatedSurfaceColor);
}
@media (hover: hover) and (pointer: fine) {
  .feature-link:hover {
    border-color: var(--heraBlueColor);
    background: var(--appElevatedSurfaceColor);
    transform: translateY(-2px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feature-link:hover {
    transform: none;
  }
}
```

Use an existing semantic anchor/routerLink or button. Do not make static cards appear clickable.
Apply the pattern to actual consumers, preserve disabled states, and rely on the global focus
ring. Use logical properties for spacing. Never animate width/height or continually pulse data.

For dropdowns, tooltips, and dialogs, reuse current Material/CDK components and their built-in
transitions, Escape handling, focus trapping/restoration, and accessible names. Do not override
overlay transforms globally or delay opening until a custom animation ends. Sidebar active
styles remain driven by router state; animate color/background rather than moving navigation.

## Future-feature acceptance checklist

- Audit hierarchy, spacing, typography, primary/secondary actions, and existing shared consumers.
- Record the matching Tagus markup/SCSS and reuse the existing port and semantic tokens.
- No hex/rgba literal in feature SCSS: if a role is missing, add the token (light + dark) first.
- Cover loading, empty, error/retry, disabled, long/missing content, and validation states.
- Preserve component APIs, forms, signals, server paging, URL filters, permission gates,
  relationship scopes, and exports.
- Keep motion purposeful and brief; no indefinite decoration or shifted data rows.
- Verify keyboard focus, touch targets, English/Arabic wrapping, RTL arrows, reduced motion,
  and light/dark contrast at mobile and desktop widths.
- Add behavior tests when behavior changes; run relevant existing tests for shared consumers.
- Document actual checks and unresolved limits; never imply a static review is visual QA.

## Verification record (2026-09-10)

Executed checks:

- `npx sass --load-path=node_modules src/styles.scss` compiles clean after the token, table and
  list-toolbar changes; the migrated component SCSS files compile individually.
- Focused Vitest runs, all green after the spec updates recorded in each feature guide:
  shared (`action-button`, `data-table` incl. the new `rows` case, `detail-header`,
  `filter-bar`, `alert`, `nav-search`, `sidebar`), lists (`admin-list`, `invoice-list`,
  `order-list`, `tenant-list`, `payment-list`, `brand-list`, `user-list`), details
  (`tenant-detail`, `vendor-detail`, `coupon-detail`, `order-detail`, `user-group-detail`,
  `tenant-vendor-detail`, `invoice-sequence-integrity`), services (`invoices-api`,
  `orders-api`, `tenants-api`, `users-api`), forms (`admin-form`, `role-form`,
  `commission-adjustment-form`), and `related-detail-tabs`.
- Full `npm test -- --watch=false` (Vitest via `@angular/build:unit-test`): **329 spec files
  passed, 0 failed**, run after every change in this pass.
- `git diff --check`: clean (trailing-blank-line noise from the boilerplate removal normalised).
- `php -l` on all twelve touched backend files.

Not performed (no running application in this session): live desktop/mobile × light/dark ×
LTR/RTL screenshots, keyboard walk-throughs, hover/touch and reduced-motion emulation, and the
backend PHPUnit suites (`vendor/` absent in the checkout). SCSS compilation and DOM unit tests
cannot establish rendered contrast, clipping, or animation appearance; those remain to be
confirmed with `ng serve` when requested.

## Remaining limitations / next items

- All 14 embedded tables across 12 pages (invoice, refund, return, webhook-delivery and
  notification details, job center, commission reports, gift-card overview/reconciliation,
  invoice sequence integrity, loyalty overview, report view) now render through
  `app-data-table [rows]` (2026-09-10): Tagus mat-table chrome, stacked mobile cards,
  `app-entity-link` reference columns and a new `rowClass` input for divergent/negative/gap
  highlights. No hand-rolled `<table>` remains under `src/app/features`. Per-page `__table`,
  `__table-wrap` and `__cell--end` SCSS was deleted; specs that counted rows/links/chips are
  scoped to `table …` because the mobile card layout duplicates every row in the DOM.
- 4 pages still hand-write `single-stats-box` markup (admin/tenant/vendor detail, dashboard
  signal tiles) — visually correct after the global fix; convert to `app-stat-card` when touched.
- Field-level errors in the FAQ forms keep their small red copy (correct); only form-level
  summaries moved to `app-alert`.
- `ORDER-OPEN-6` is closed for `coupon_id`/`refunded_total`/`paid_at`; `order_items.vendor_id`
  is still not serialized.
- `INV-OPEN-1` is closed for `tenantId`; the buyer remains a bare `user_id` and `pdf_ready`
  still has no `/pdf` route on the admin guard.
