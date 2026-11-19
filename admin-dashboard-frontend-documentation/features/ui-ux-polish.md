# Shared UI/UX polish and motion

## Sidebar submenu overlap — 2026-11-19

Closing Orders while its Fulfilment subgroup was still expanded let the Shipments and Returns
rows paint over Finance. The Tagus-derived navigation tree now keeps Angular Material's default
panel clipping. Sidebar group headers and nested links draw the existing focus outline inside
the row so the panel edge preserves the full outline.

The [sidebar browser regression](../../e2e/sidebar.spec.ts) starts on Shipments, closes Orders,
opens Finance, and reopens Orders to check that the active link returns. It passed in Chrome with
mocked APIs for Arabic desktop light, English desktop dark, and Arabic mobile dark with reduced
motion. The focused sidebar unit suite also passed.

## Detail/dialog/theme redesign — 2026-11-05

This section supersedes the older cobalt/Fraunces palette and the earlier exemption for
literal colors in Tagus global sheets. The owner explicitly authorized a palette/font change
inside the existing token system, unattended design decisions, and omission of screenshots
and checks requiring a running app. Backend contracts, generated code, routing, and guards
remain outside this work. The original specification remains at the repository root.

### Research and decisions made instead of approval stops

Research was available through web search and Context7. Sources consulted:

- [WAI-ARIA modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/):
  retain a trapped modal focus sequence, accessible name, Escape handling, and focus return;
  favor the least destructive initial action for irreversible confirmations.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/): normal text requires 4.5:1 contrast; large text
  and meaningful non-text controls require 3:1. Status labels/icons supplement hue.
- [Carbon productive typography](https://www.carbondesignsystem.com/building-blocks/foundations/typography/style-strategies):
  use restrained typography for data-heavy tasks, reserving expressive type for other contexts.
- [Angular Material dialog documentation](https://github.com/angular/components/blob/main/src/material/dialog/dialog.md),
  retrieved via Context7 `/angular/components`: preserve MatDialog/CDK focus trap and restore;
  `disableClose` affects both backdrop and Escape, so dirty-backdrop handling needs separate
  Escape forwarding. Context7 did not expose a pinned v22 entry; installed Angular Material
  22 declarations and the existing app implementation were also inspected.

These are accessibility/implementation references, not alternative visual systems. Structural
references remain Tagus order details, invoice details, product details, member-profile personal
information/stats, task details, and form/confirmation dialogs. Existing card spacing, radii,
table treatment, and mobile breakpoint are retained.

Palette options considered (50 → 950):

| Option    | Brand scale                                                                    | Light link / fill | Dark link | Decision                                                                               |
| --------- | ------------------------------------------------------------------------------ | ----------------- | --------- | -------------------------------------------------------------------------------------- |
| Deep teal | `f0fdfa ccfbf1 99f6e4 5eead4 2dd4bf 14b8a6 0d9488 0f766e 115e59 134e4a 042f2e` | `#115e59`         | `#99f6e4` | Selected: strong link contrast, clear distinction from violet progress and rose danger |
| Indigo    | `eef2ff e0e7ff c7d2fe a5b4fc 818cf8 6366f1 4f46e5 4338ca 3730a3 312e81 1e1b4b` | `#3730a3`         | `#c7d2fe` | Viable alternative, closer to the previous cobalt identity                             |

All eleven exact teal values are declared as `--appBrand50` through `--appBrand950` in `_tokens.scss`.
Both options use the same slate neutral scale (50 → 950): `f8fafc f1f5f9 e2e8f0 cbd5e1
94a3b8 64748b 475569 334155 1e293b 0f172a 020617`. Light surfaces are white/slate-100,
dark canvas/card/raised surfaces are `#0b1320` / `#111c2b` / `#1e293b`. Text uses slate-900
and slate-600 in light; `#f1f5f9`, `#d5deea`, and `#b6c4d5` in dark. Control borders are
`#718096` / `#7b8ba2`. Both options retain semantic success, warning, danger, info, and
progress roles rather than repurposing brand color to mean status.

| Option contrast check | Link on light muted surface | Link on dark raised surface | White on brand fill |
| --------------------- | --------------------------: | --------------------------: | ------------------: |
| Teal                  |                      6.92:1 |                     11.60:1 |              7.58:1 |
| Indigo                |                      9.07:1 |                      9.81:1 |              9.93:1 |

Both clear AA on these base roles. Teal was selected for its stronger dark-surface contrast
and separation from progress purple; the broader surface/tint regression matrix below applies
to the implemented teal option. Alternatives were evaluated, not shipped as a second theme.

Implemented semantic text colors (light / dark): success `#08663d` / `#14b8a6`, danger
`#9d174d` / `#fda4af`, warning `#92400e` / `#fbbf24`, info `#075985` / `#7dd3fc`, progress
`#5b21b6` / `#d8b4fe`, caution `#9a3412` / `#fb923c`. Filled primary/danger buttons remain
`#115e59` / `#9d174d` with white text in both themes. Pale dark-theme label colors must
never become white-text button fills. `--appLinkColor` / `--appLinkHoverColor` are the one
link pair; a filled-primary link explicitly opts into the white foreground variant.

Font options were (1) Public Sans + IBM Plex Sans Arabic + IBM Plex Mono and (2) IBM Plex
Sans + IBM Plex Sans Arabic + IBM Plex Mono. Option 1 is selected because all required
packages are already installed, Latin/Arabic interfaces share a restrained sans hierarchy,
and IDs remain monospaced. `npm.cmd ping --fetch-retries=0 --fetch-timeout=15000` failed
with network `EACCES`; no new font download was attempted. The unused Fraunces package
was removed successfully with an offline npm uninstall, along with its global font imports.
The active heading stack now follows the UI sans stack; Arabic still switches at the HTML
language hook so Material and overlays inherit it. Type roles: 12/18px metadata, 13/20px
dense data, 14/21px body, 15/22px sections, 20/28px figures, 24/32px page titles; weights
400/500/600/700, Arabic leading up to 1.7 and no tracking. Existing Tagus responsive type
rules continue to apply. Money/figures retain tabular numerals.

Dialog anatomy chosen without the approval pause: Tagus title/icon/close header, a bounded
scrollable projected body, and a sticky projected action footer with Cancel before the
primary end-side action. Small/medium/large/mobile-fullscreen sizes and default/warning/danger
tones are shell inputs. CDK remains responsible for modal semantics and focus containment;
the shell does not create a second nested dialog. Long settlement/payout details remain
modals with scrollable bodies to preserve their existing interaction and result contracts;
a side sheet was considered but not selected in this behavior-preserving pass. The pilot
approval stop was also bypassed under the explicit unattended instruction.

Entity variants follow these Tagus compositions (stack columns below 768px):

```text
Transactional: [identity/status/actions] [money/status/date summary]
               [Overview | existing lazy related tabs]
               [items + financial sections (8)] [references/lifecycle (4)]
               [collapsed technical details]
People:        [avatar/name/status/actions] [account facts summary]
               [Overview | existing lazy related tabs]
               [identity/contact sections (8)] [organization/audit (4)]
               [collapsed technical details]
Catalog:       [identity/status/actions] [existing facts summary]
               [Overview | existing lazy related tabs]
               [media + EN/AR content (8)] [references/audit (4)]
               [collapsed technical details]
Configuration: [identity/status/actions] [configuration summary]
               [Overview | existing lazy related tabs]
               [compact definition sections (8)] [scope/audit (4)]
               [collapsed technical details]
```

### Contrast evidence and limits

`node scripts/check-theme-contrast.mjs` checks 382 combinations against actual token values:
six surface roles, each status tint composited on those surfaces, link/hover pairs, semantic
status labels, heading/body/muted text, and white text on primary/danger fills. Text pairs pass 4.5:1; focus rings and control borders pass 3:1.

| Role (minimum across checked surfaces) |  Light |    Dark |
| -------------------------------------- | -----: | ------: |
| Link                                   | 5.82:1 |  7.43:1 |
| Hover link                             | 7.27:1 |  8.31:1 |
| Success                                | 5.66:1 |  4.64:1 |
| Danger                                 | 6.08:1 |  6.11:1 |
| Warning                                | 5.63:1 |  5.88:1 |
| Info                                   | 5.82:1 |  6.42:1 |
| Progress                               | 6.90:1 |  6.59:1 |
| Body text                              | 6.92:1 | 10.77:1 |
| Muted text                             | 5.68:1 |  8.25:1 |
| White on primary fill                  | 7.58:1 |  7.58:1 |
| White on danger fill                   | 7.88:1 |  7.88:1 |

The token check caught and fixed success/danger colors that passed on a card but failed on a
raised/tinted surface. It is not a claim that every rendered pixel has been verified. An informational secondary evaluation of the published
[APCA-W3 0.0.98G-4g formula](https://apcaw3.myndex.com/docs/APCA-W3-LaTeX.html) produced
Lc 79.7 for light links on the muted surface, -87.5 for dark links on the raised surface,
80.0 / -82.4 for body text on those surfaces, and -90.8 for white on primary fill.
Negative values indicate reverse polarity. This was a standalone equation calculation,
not a font-size/weight certification or a bundled dependency. WCAG AA remains the gate.

### Track inventory and reusable patterns

Detailed preservation inventories, bug lists, and verification records are maintained in
`review/detail-redesign-report.md`, `review/dialog-redesign-report.md`,
`review/bug-link-redesign-report.md`, and `review/redesign-code-review.md`.
Track A's ten concrete shared-UI fixes include link affordance/fallback/truncation, stable
data rows, valid table headings, bidi isolation, mobile wrapping, 44px menu targets, a named
loading spinner, and the flash-sale test navigation rejection. Track E additionally fixes
legacy low-contrast placeholder/muted roles and separates dark labels from filled controls.
External Maps-key rotation, broader duplicate-fixture cleanup, intentional Material override
specificity, coverage policy, orphan build chunks, and runtime axe checks are deferred with
reasons in the bug report. No API behavior is inferred from static UI findings.

```html
<app-entity-link type="currency" [id]="currency.id" [name]="currency.code" />
<!-- Only when placed on a filled primary background: -->
<app-entity-link type="tenant" [id]="tenant.id" [name]="tenant.name" surface="primary" />
<app-technical-details [recordId]="record.id" />
```

Theme consumers include all Tagus global sheets, Material controls/menus/dialogs, sidebar,
header, table cards, feature sections, and ApexCharts. Charts resolve the same runtime tokens;
their non-browser fallback uses CSS system colors instead of a second hard-coded palette.
Print-specific neutral roles remain fixed in `_tokens.scss`. Model color input values are
data, not theme literals, and are intentionally retained.

Further review separated Material's own `on-primary` / `on-error` foregrounds from the
permanent Tagus button fill pair: white in light mode and deep teal/slate in dark mode.
This keeps stock checked controls readable against Material's pale dark-theme primary/error
roles, while explicit Tagus primary/destructive buttons retain white labels on dark fills.
Those four additional combinations are included in the 382-check contrast gate.

The rollout also includes 187 relative-date displays (full absolute tooltips and accessible
labels, localized through `Intl.RelativeTimeFormat`; calendar dates stay absolute) and 32
multi-action detail headers with a primary action and secondary disclosure. The remaining
12 headers contain only a back action. The disclosure deliberately uses native disclosure
and `role="group"` semantics with Tab, Escape/focus return, and outside dismissal. It does
not claim ARIA menu arrow navigation: projecting existing custom action buttons into a
generic menu would change their activation semantics. Original buttons, permission gates,
disabled states, callbacks and results are preserved. This is a documented implementation
choice in place of the proposal/pilot approval pauses.

### Checks not performed

Before/after screenshots and running-app visual checks were **not performed** by instruction:
desktop/tablet/mobile, light/dark, EN/AR and RTL rendering, browser keyboard/focus-return,
touch behavior, reduced-motion rendering, console/network inspection, and route-by-route
axe checks. Web/Context7 research was performed; npm registry access was unavailable.
No dev server, application build command, branch, commit, or `.git` operation was run.

### Final verification record

| Command                                                                                           | Result                                                                                              |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `cmd /c npm run lint`                                                                             | PASS, exit 0; zero errors/warnings                                                                  |
| `cmd /c npx ng test --watch=false`                                                                | BLOCKED/FAIL, exit 1 during bundle compilation; 0 tests executed (no pass/fail assertions reported) |
| `npx.cmd ngc --noEmit -p tsconfig.spec.json`                                                      | PASS, exit 0; Angular template/spec type validation                                                 |
| `npx.cmd sass --load-path=node_modules src/styles.scss .redesign-theme-check.css --no-source-map` | PASS, exit 0; temporary output removed                                                              |
| `python review/check-detail-preservation.py`                                                      | PASS: 44 screens, 0 failures                                                                        |
| `node scripts/check-theme-contrast.mjs`                                                           | PASS: 382 contrast pairs, plus global stylesheet literal checks                                     |

The required test gate was attempted in full twice and also in focused agent runs. Each
attempt stopped before execution with `Cannot read directory "../../../../../..": Access is
denied. [plugin angular-compiler]`, followed by unresolved existing styles, fonts and Angular
packages. The final full attempt failed after 19.159 seconds. This is a sandbox filesystem
limitation, not a passing test suite; assertions and runtime behavior remain unverified.
PowerShell blocks the `npm.ps1` / `npx.ps1` shims, so Windows `cmd /c` or `.cmd` executables
were used without altering execution policy. No application configuration was weakened to
hide the test failure. Approval escalation is unavailable in this environment.

Migration coverage: **44/44 detail screens and 14/14 concrete dialogs**, with none omitted.
Eight large features have summary children, orders have a separate money-details child,
32 multi-action headers use the disclosure, and 12 headers correctly retain their only back
action. Existing independent related-resource states remain intact; presentation checks do
not establish visual equivalence. The requested reviewer-agent pass was performed and its
concrete findings fixed; `/code-review` was unavailable, so that literal command was not run.

### Resumed-run cleanup

Relative dates and the secondary-action disclosure were already finished when the run resumed;
no implementation was repeated. Removed `.redesign-theme-check.css` and the one-off
`review/detail-format.log`, `detail-lint.log`, `detail-typecheck.log`, and
`redesign-test-gate.log`. Their meaningful results are recorded above. Earlier migration
scripts and the temporary npm cache were already removed.

Kept the four track/reviewer reports and `detail-preservation-checklist.md` as the handoff
record. Kept `review/check-detail-preservation.py`, `detail-presentation-baseline.json`, and
`detail-date-migrations.json` together so the 44-screen content check remains reproducible;
the baseline contains expressions/actions/states/tabs rather than copied full templates.
Kept `scripts/check-theme-contrast.mjs` as a reusable regression check against the actual
tokens and global stylesheet literals. Existing unrelated review history was left intact.
The resumed run does not invoke Angular tests again; the orchestrator owns that runtime gate.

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

## Form field alignment ? 2026-11-05

Convention: one Material floating label, native Material required marker, fixed
subscript reservation. Reference: Tagus `forms/advanced-form` markup/SCSS and the
existing `_form.scss` port. Removed duplicate external labels and retained the
existing theme, icons, IDs, translation keys, controls, and product hint blocks.
Shared entity, timezone, money, password, date and time controls now render their
errors in Material subscripts; `FieldErrorStateDirective` bridges wrapper errors
to MatInput without changing values or validators. Compact entity filters retain
their existing label and error presentation. Settings text controls and confirmation
dialogs also use floating labels. Form rows are top aligned.

Reusable usage remains `<app-entity-select [label]="label" [source]="source" />`;
plain inputs use `<mat-form-field><mat-label>?</mat-label><input matInput /></mat-form-field>`.

Static audit covered shared components/forms and feature template label/subscript
patterns, including these form/dialog directories:

account-freeze-dialog, admin-form, banner-form, brand-form, category-form, color-form, commission-adjustment-form, coupon-delete-dialog, coupon-form, currency-form, faq-category-form, faq-form, faq-reorder-dialog, flash-sale-form, geo-form, payout-details-dialog, payout-hold-dialog, platform-settings, platform-settings-page, product-form, role-form, settlement-details-dialog, shipping-provider-form, support-ticket-moderation-form, tag-form, tax-form, tenant-admin-form, tenant-branch-form, tenant-form, tenant-role-form, tenant-vendor-form, user-form, vendor-address-dialog, vendor-admin-form, vendor-document-dialog, vendor-form, vendor-payout-account-dialog, vendor-role-form, webhook-block-dialog.

Feature files changed (labels or fixed subscript sizing):

- `src/app/features/auth/pages/forgot-password/forgot-password.component.html`
- `src/app/features/auth/pages/login/login.component.html`
- `src/app/features/auth/pages/verify-code/verify-code.component.html`
- `src/app/features/banners/pages/banner-form/banner-form.component.html`
- `src/app/features/brands/pages/brand-form/brand-form.component.html`
- `src/app/features/categories/pages/category-form/category-form.component.html`
- `src/app/features/commissions/pages/commission-adjustment-form/commission-adjustment-form.component.html`
- `src/app/features/coupons/pages/coupon-form/coupon-form.component.html`
- `src/app/features/faqs/pages/faq-category-form/faq-category-form.component.html`
- `src/app/features/faqs/pages/faq-form/faq-form.component.html`
- `src/app/features/products/pages/product-form/product-form.component.html`
- `src/app/features/profile/pages/profile/profile.component.ts`
- `src/app/features/settlements/components/payout-hold-dialog/payout-hold-dialog.component.ts`
- `src/app/features/taxes/pages/tax-form/tax-form.component.html`
- `src/app/features/tenant-admins/pages/tenant-admin-form/tenant-admin-form.component.html`
- `src/app/features/tenant-branches/pages/tenant-branch-form/tenant-branch-form.component.html`
- `src/app/features/tenant-settings/pages/tenant-settings-editor/tenant-settings-editor.component.html`
- `src/app/features/tenant-vendors/pages/tenant-vendor-detail/tenant-vendor-detail.component.html`
- `src/app/features/tenant-vendors/pages/tenant-vendor-form/tenant-vendor-form.component.html`
- `src/app/features/users/pages/user-form/user-form.component.html`
- `src/app/features/vendor-admins/pages/vendor-admin-form/vendor-admin-form.component.html`

External labels retained for avatar and document/product uploads, gallery dropzone,
settings rich text/file controls, location trigger and the paired native coordinate
inputs. The coordinate inputs share the same label convention within their row;
filter-bar labels are intentionally unchanged. Translatable and morph actor controls
already use Material labels (the latter inherits the entity picker correction).
No new translation copy or backend changes were needed.

Verification: entity-select regression spec asserts the floating label, absence of
an outer label and fixed subscript reservation. Angular tests were attempted but
compilation encountered filesystem access-denied/style resolution errors in the
sandbox. No dev server or production build was run. Desktop/mobile, light/dark,
LTR/RTL, keyboard, touch, reduced motion and long-error visual checks have not been
performed; multiline subscripts may grow to preserve readable error text.
