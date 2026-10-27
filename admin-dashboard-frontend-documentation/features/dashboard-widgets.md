# Dashboard Widgets — Overview

One endpoint powering the landing screen: `GET /dashboard/widgets/{key}` — one widget per call,
four fixed admin keys, three period values. **There is no key-registry endpoint** — the frontend
hardcodes the keys. Verified against source 2026-09-04.

## Backend contract (verified against source)

`Modules/Dashboard/routes/admin-api.php` — a single route (`admin-api.php:9`); permission in the
controller constructor (`['auth:admin-api', 'permission:dashboard.show']`):

| Verb | Path                                                | Permission |
| ---- | --------------------------------------------------- | ---------- |
| GET  | `/api/admin/v1/dashboard/widgets/{key}?period=today | 7d         | 30d` | `dashboard.show` |

- **Admin widget keys (exactly four**, hardcoded in `DashboardService::KEYS['admin-api']`,
  `DashboardService.php:17`): `overview`, `payment_health`, `vendor_approvals`, `support`.
- `period` accepts `today | 7d | 30d` (`WidgetRequest`, sometimes-validated); default `today`.
  Unknown key **or** invalid period → **404** (`dashboard::app.errors.not-found`) — the service
  throws `ModelNotFoundException`, the controller maps it properly.
- ACL: single key `dashboard.show`.

## Response shape

Envelope `{ data, success, statusCode }` where `data` is:

```jsonc
{
  "key": "payment_health",
  "period": "7d",
  "available": true,
  "data": { … },                 // widget-specific — see below
  "generated_at": "2026-09-04T…",
  "cache_ttl_seconds": 300
}
```

Widget payloads (raw arrays, no Resources):

| Key                | `data` contents                                                                                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `overview`         | Full platform metric set: `revenue` (**money string** via bcmath 2dp), `orders`, `tenants`, `vendors`, `failed_payments`, `pending_vendor_approvals`, `open_support_tickets` — ints otherwise |
| `payment_health`   | `{ failed_payments: <int> }`                                                                                                                                                                  |
| `vendor_approvals` | `{ pending_vendor_approvals: <int> }`                                                                                                                                                         |
| `support`          | `{ open_support_tickets: <int> }`                                                                                                                                                             |

Server-side cache: `Cache::remember` keyed
`dashboard:admin-api:{actorId}:{tenantId|0}:{vendorId|0}:{key}:{period}:base`, TTL
`dashboard.cache_ttl_seconds` (default 300). Identical repeat calls within 5 minutes are served
from cache — do not build a spinner-heavy auto-refresh faster than that. (Note:
`documentation/modules/dashboard.md` describes a currency discriminator in the cache key; the code
has none — the key ends at `:base`.)

## Constraints

1. **Keys are hardcoded client-side** (`nav.config`/dashboard page), period is a segmented
   control — three values only.
2. Four sequential GETs render the landing screen (one per widget); fire them in parallel,
   **each with its own skeleton state** — one slow widget must not block the other three.
   Use the loading interceptor's opt-out for background refreshes.
3. `revenue` is the only money field — string formatting rules apply; every other number is an
   int counter.
4. Widgets are read-only telemetry; there is no drill-down endpoint behind them. Link `failed_payments`
   → `/payments?status=failed`, `pending_vendor_approvals` → the tenant-vendors screen,
   `open_support_tickets` → `/support-tickets` — client-side navigation, not API-driven.
5. 404 on a widget means the key registry changed — degrade to a hidden tile, not a crash.

## Landing dashboard presentation follow-up (2026-09-05)

The existing `src/app/features/dashboard/dashboard.component.scss` now wraps quick-link text,
provides keyboard-equivalent surface feedback, limits hover lift to fine pointers, mirrors RTL
arrows, and bounds decorative entry motion with reduced-motion support. Data/widget contracts
and component logic are unchanged. The shared route/card/button refinements, Tagus references,
reusable snippets, and verification limits are in [UI/UX polish](ui-ux-polish.md).

## Implementation (2026-09-05)

### Audit of the pre-existing component

`src/app/features/dashboard/dashboard.component.{ts,html,scss}` was read in full before anything
was written.

**Already correct — preserved verbatim:**

- The Tagus hero (`.dashboard-hero`, orbit visual, primary/secondary actions) and its responsive,
  dark-theme and RTL rules.
- The permission-filtered quick links: `flattenNavLinks(NAV_ITEMS)` → drop `/dashboard` → filter by
  `PermissionService.hasAny(session.admin()?.role, link.permission)` → cap at 8. Public behaviour,
  the `@empty` copy and the `quickLinks()` computed are unchanged.
- The whole documented polish pass: `overflow-wrap: anywhere` on quick-link text, the
  `:focus-visible` surface that matches hover, hover lift confined to
  `@media (hover: hover) and (pointer: fine)`, RTL-mirrored arrows, the bounded one-shot orbit
  animation and both `prefers-reduced-motion` blocks.
- The three static shell "signal" tiles (`shell` / `modules` / `guard`) and the `signals()`
  computed. They describe the shell, not the platform, so the real telemetry was added **above**
  them rather than replacing them.

**Genuinely missing — the whole gap:** the component never touched the widgets API. There was no
service, no model, no period control, no per-tile state, no drill-down and no `dashboard.show`
gate anywhere on the screen. Everything below is new; nothing existing was rewritten.

### What was added

| File                                                                   | Role                                                                                                                                                                 |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/features/dashboard/models/dashboard-widget.model.ts`          | The four keys, the three periods, the widget envelope, the metric shape, two type guards. Every constant is annotated with the `Modules/Dashboard/` line it mirrors. |
| `src/app/features/dashboard/services/dashboard-widgets-api.service.ts` | `DashboardWidgetsApiService.widget(key, period, { background })`. Composes `ApiClient`; components never touch `HttpClient`.                                         |
| `src/app/features/dashboard/dashboard.permissions.ts`                  | `dashboard.show` plus the three **destination** keys, all imported from the generated `PermissionKey` union.                                                         |
| `dashboard.component.{ts,html,scss}`                                   | The widget section, added above the untouched signals/quick-links blocks.                                                                                            |

Contract decisions:

- **`CrudApiService` is deliberately not extended.** One route, one verb, no collection, no id, no
  pagination — inheriting would hand callers five methods mapping to no endpoint (the same
  reasoning `WalletApiService` records).
- **Keys and periods are closed sets held client-side.** `DashboardService::KEYS['admin-api']` and
  `PERIODS` are PHP constants and there is no registry endpoint. An out-of-contract argument is
  rejected in the service and **no request is issued** — the round trip would only ever return the
  404 the guard already produces.
- **Four independent subscriptions, never a combinator.** `forkJoin`/`combineLatest` would make the
  slowest widget the deadline for all four and let one failure take the screen down. Each key owns
  a `DashboardWidgetState` (`loading` | `ready` | `unavailable` | `hidden` | `error`) in a single
  `Record` signal.
- **404 → `hidden`.** The tile disappears entirely; if every key 404s the section is not rendered at
  all and the quick links remain the whole screen. Never a crash, never a sign-out (hard rule 3).
  Any other failure → that tile's own `app-error-state` with its own retry. 403 is toasted
  centrally and lands in the same inline error (hard rule 4).
- **`available: false` → `unavailable`**, an in-band state with its own copy, not an error.
- **`revenue` is rendered verbatim.** It is projected as a string into `app-stat-card`, which
  already isolates numeric values with `<bdi dir="ltr">`. No `parseFloat`, no `DecimalPipe`, no
  locale reshaping (hard rule 6). The six counters go through `String(...)`; a missing metric
  renders the em-dash rather than `undefined`.
- **No auto-refresh.** The server caches for `cache_ttl_seconds` (300), so a faster poll would
  re-serve identical bytes behind a spinner. Refresh is manual (whole section) or per-tile (retry),
  and both pass `{ background: true }`, which sets `SKIP_GLOBAL_LOADING` on the `HttpContext` so the
  global loading bar stays quiet.
- **Drill-downs are plain client-side links** gated on the **destination's** generated show key —
  `payments.transactions.show`, `tenant-vendors.show`, `support-tickets.show` — never on
  `dashboard.show`. Targets: `/payments?status=failed` (`status` from the generated
  `PaymentPaymentStatus.FAILED`), `/tenant-vendors?status=1` (generated `TenantVendorStatus.PENDING`),
  and the literal path `/support-tickets`. The support route is being added separately, so nothing
  here imports from that feature or registers the route.

### Tagus screens ported

| Element                                | Tagus source                                                                                                                                                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Widget cards, headers, spacing         | `tagus/src/app/dashboard/ecommerce/` + `analytics/` `mat-card.tagus-card` compositions                                                                                                                         |
| KPI tiles                              | `single-stats-box` (already extracted into the shared `app-stat-card`, itself a port of the dashboard stat box)                                                                                                |
| Period segmented control               | `tagus/src/app/ui-kit/button-toggle/` — `mat-button-toggle-group`, already themed by the app's ported `src/styles/_ui-kit.scss` (`.mat-button-toggle-group-appearance-standard`, `.mat-button-toggle-checked`) |
| Skeleton / inline error                | the app's existing `app-skeleton` and `app-error-state`, both Tagus-token compositions                                                                                                                         |
| Refresh control, hover/focus treatment | the existing `.dashboard-hero__secondary` button pattern in this same stylesheet                                                                                                                               |

No new palette, type scale, radius or shadow was introduced; every colour is an existing
`--heraBlueColor` / `--appBorderColor` / `--appMutedSurfaceColor` / `--appElevatedSurfaceColor`
token, and all motion goes through `--app-motion-duration` / `--app-motion-ease`.

### Tests

`src/app/features/dashboard/services/dashboard-widgets-api.service.spec.ts` — 10 cases: the exact
path and verb, the `period` param, the default `today`, all four keys, all three periods, no
request for an out-of-registry key or period, **no `X-Tenant-ID`**, the `SKIP_GLOBAL_LOADING`
opt-out on/off, and the flat envelope unwrapped with `revenue` untouched.

`src/app/features/dashboard/dashboard.component.spec.ts` — 22 cases: four parallel requests, the
period control limited to three values and re-fetching all four, background refresh, an independent
skeleton per tile, a 404 hiding one tile while the other three render, a non-404 showing that
tile's own retry, `available: false` rendering the unavailable state, `revenue: '1234.50'` reaching
the DOM unreformatted, the drill-down hrefs, drill-downs present only with the destination
permission, the section hidden without `dashboard.show`, and the pre-existing hero / signals /
quick-links behaviour (permission filtering, the 8-link cap, the empty copy).

```
$ npx ng test --filter "DashboardComponent|DashboardWidgetsApiService"
 Test Files  2 passed | 277 skipped (279)
      Tests  32 passed | 2232 skipped (2264)
```

`src/app/core/i18n/catalogue.spec.ts` fails for these keys until the fragment is merged — see
below. That spec was **already red** before this change for an unrelated in-flight feature's keys
(`webhooks.*`).

### i18n

New copy is in `admin-dashboard-frontend-documentation/.i18n-fragments/dashboard.json` under the
existing `page.dashboard.*` root (namespace `page.dashboard.widgets.*`), English and Arabic at exact
key parity, with genuine Arabic copy including Arabic-Indic digits in the period labels. The live
catalogues were not edited; the fragment is deep-merged centrally.

### Verification actually performed

- Vitest: the 32 cases above, run and green. AOT template type-checking passed as part of the test
  build.
- **No visual verification was performed.** A dev server cannot be run here, so light/dark, LTR/RTL,
  mobile/desktop, keyboard, touch and `prefers-reduced-motion` were reasoned about from the ported
  Tagus rules and the existing stylesheet, not observed. The responsive grid (3 → 2 → 1 columns; the
  overview metric row 7 → 4 → 2 → 1), the dark-theme refresh button, the RTL-mirrored link arrow and
  the hover-only lift all follow the same media queries the existing polished blocks use, but they
  have not been seen rendered.

### Backend limitations and open questions

1. **No key registry.** The four keys are a PHP constant. Adding a fifth widget requires a frontend
   change; removing one silently 404s, which is why the 404 path hides the tile.
2. **`available` is always `true` today.** `DashboardService::widget()` hardcodes it. The
   `unavailable` branch is contract-driven and currently unreachable in production.
3. **No per-widget cache metadata beyond `cache_ttl_seconds`.** `generated_at` is the cache-fill
   time, so a cached response reports an age up to five minutes old. It is shown verbatim rather
   than presented as "live".
4. **No drill-down endpoint.** All three links are client-side navigation into existing list
   screens; the counters and the lists are computed independently and can disagree while a widget
   response is still within its 300 s cache window.
5. **The `/dashboard` route carries no `permission`** (`src/app/app.routes.ts`), which is correct —
   the landing screen must resolve for every signed-in operator. The gate is therefore applied to
   the widget section in the template via `*appHasPermission="dashboard.show"`. Adding a route-level
   `permission` would lock an operator without `dashboard.show` out of the landing page entirely.
6. **Open question:** `DashboardWidgetSnapshot` exists as a model in the module but no admin route
   reads it. If snapshot history is later exposed, this screen is the natural consumer.

## Landing dashboard redesign (2026-09-11)

### Backend adjustments (additive, `Modules/Dashboard/`)

`DashboardService::KEYS['admin-api']` grew from four to **twelve** keys. The new eight are
**composite** widgets: `DashboardService::ADMIN_COMPOSITE` maps each to its own
`DashboardRepository::platform*()` query instead of a slice of `platformMetrics()`. Same route,
same envelope, same `period` validation, same 300 s cache, same 404 for an unknown key.

| Key                  | `data`                                                                                                                                  | Period-aware                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orders_trend`       | `{ granularity: 'hour'                                                                                                                  | 'day', points: [{ bucket, orders, revenue }] }`— zero-filled buckets; hourly for`today`, daily for `7d`/`30d`; `revenue` is paid-payment money per bucket (bcmath string) | yes |
| `orders_by_status`   | `{ items: [{ status, count }] }` — `OrderStatus` value strings                                                                          | yes                                                                                                                                                                       |
| `payments_by_status` | `{ items: [{ status, count, amount }] }` — `PaymentStatus` value strings, `amount` bcmath                                               | yes                                                                                                                                                                       |
| `top_tenants`        | `{ items: [{ tenant_id, name, revenue, orders }] }` — top 5 by paid revenue; `name` resolved through the translatable model             | yes                                                                                                                                                                       |
| `top_vendors`        | `{ items: [{ vendor_id, name, revenue, orders }] }` — top 5 vendor-owned orders by paid `grand_total`                                   | yes                                                                                                                                                                       |
| `recent_orders`      | `{ items: [{ id, order_number, tenant_id, tenant, vendor_id, customer, status, payment_status, grand_total, created_at }] }` — newest 8 | no                                                                                                                                                                        |
| `catalog`            | `{ products, active_products, products_under_review, categories, brands, pending_reviews }`                                             | no                                                                                                                                                                        |
| `customers`          | `{ users, new_users, active_tenants, active_vendors, approved_vendor_links, pending_vendor_approvals }`                                 | `new_users` only                                                                                                                                                          |

Date bucketing is driver-portable (`DATE_FORMAT` on MySQL, `strftime` on the SQLite test
database). `php -l` passes; the module's PHPUnit suite could not be run here (no `vendor/`).

### Frontend

Tagus `dashboard/ecommerce` composition, ported with existing primitives:

- **Page header** — greeting by first name, "figures generated … cached" line, the period
  segmented control and background refresh (unchanged semantics).
- **Jump strip** replaces the quick-access card grid: the same permission-filtered nav links as
  compact icon chips (`.dashboard-jump__chip`), capped at eight.
- **KPI row** — paid revenue, orders placed, new customers (with total), failed payments; each is
  an `app-stat-card` inside an `app-dashboard-tile`, with destination-gated links.
- **Orders and revenue** (`orders_trend`) — ApexCharts column + area with two axes; **Orders by
  status** donut with a centre total and a legend; **Payments by status** horizontal bar. Chart
  colours are read from the theme tokens at render time with Tagus's literals as fallback; every
  chart has `animations: false` and an empty state when a period has no buckets.
- **Recent orders** — `app-data-table [rows]` with order/tenant links, status chips, verbatim
  money strings; **Needs attention** queue (failed payments, pending approvals, open tickets,
  products under review, reviews awaiting moderation) with tone-highlighted non-zero rows and
  destination-gated arrows; **Top tenants / Top vendors** ranking lists with share bars (Tagus
  sales-by-locations); **Marketplace** facts list.
- `app-dashboard-tile` (`components/dashboard-tile/`) owns the per-widget loading / error /
  unavailable / hidden treatment so the page composes cards instead of repeating the switch.
- Money never passes through a number for display. The single coercion is `trendSeries()`,
  where revenue is converted only to place a point on the chart.

Removed: the hero banner with the orbit animation, the three static "shell signal" tiles and the
quick-access card grid; their i18n keys were dropped from `page.dashboard`.

Specs: `dashboard.component.spec.ts` rewritten (fetching, per-tile states, raw money strings,
chart/series derivation with `apx-chart` stubbed, recent-orders table, attention queue, permission
gating, shortcut strip); `dashboard-widgets-api.service.spec.ts` asserts the twelve-key registry.

Not verified visually (no running app): chart rendering, the donut centre overlay alignment, the
KPI row at tablet widths, and dark-mode contrast of the chart axes.
