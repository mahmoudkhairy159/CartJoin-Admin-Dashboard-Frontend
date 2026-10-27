# Search Query Log — Ops (read-only, one endpoint)

What shoppers searched for, per tenant, with result counts — the raw material for merchandising
and zero-result fixes. Verified against source 2026-09-04.

## Backend contract (verified against source)

`Modules/Search/routes/admin-api.php` — a single route (`admin-api.php:15`):

| Verb | Path                             | Permission              |
| ---- | -------------------------------- | ----------------------- |
| GET  | `/api/admin/v1/search/query-log` | `search-query-log.show` |

`auth:admin-api` sits on the route group (`:14`), the permission in the controller constructor.
That is the **entire** admin surface of the Search module — no aggregates, no top-terms endpoint,
no export. ACL: exactly `search-query-log.show`.

## Behaviour

- Hand-rolled filters (`SearchController.php:44-60`): **`search`** (string), `tenantId` (int),
  `zeroResultsOnly` (boolean — `result_count = 0`), `dateRange` (2-element array). Note the param
  is `zeroResultsOnly`, not an `isActive`-style flag.
  > **Correction (2026-09-05).** An earlier revision of this guide listed only the last three,
  > having transcribed the controller's `$request->filled()` branches from the second one onward
  > and skipped the first. `search` is real: the controller forwards it, and
  > `SearchQueryLogFilter::search()` matches `query` LIKE plus the owning tenant's translated
  > `name` and `code`. The search box is enabled.
- `per_page` read explicitly, default 15. Fixed `latest()` ordering — no sort control.
- **No user attribution**: rows carry no user id — privacy by omission. Do not design a
  "searches by customer" view from this data; it does not exist.

## Response shape

`SearchQueryLogResource`: `id`, `tenant_id`, `query` (raw string — render with bidi isolation
for Arabic UIs; it is user input), `result_count` (int), `filters` (decoded `filters_json` —
untyped; render as key/value chips, tolerate any shape), `created_at`.

Standard `data` + `pagination` envelope. No money, no enums, no labels.

## Feature shape

A single list screen: filter bar (tenant select, zero-results toggle, date range), table, and a
client-side "top queries" summary computed from the current page (the API provides no aggregate).
The zero-results toggle is the operational core — that filtered view is what a merchandiser
works from. Treat `query` as untrusted user input: escape on render (Angular does by default),
never `innerHTML`.

No `X-Tenant-ID`; `?tenantId=` narrows. `documentation/modules/search.md:65-66` agrees on the
route and filters (it omits `per_page` — minor).

## Implementation

### Files

| File                                                                         | Role                                                                                                              |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/app/domain/models/search-query-log.model.ts`                            | The resource's five fields; `filters` is `unknown`, and the absence of user attribution is documented on the type |
| `src/app/features/search-query-log/search-query-log.permissions.ts`          | The single `search-query-log.show` key                                                                            |
| `src/app/features/search-query-log/models/search-query-log-filters.model.ts` | `SearchQueryLogFilters`, `zeroResultsFlagQueryValue`, empty sortable list, page sizes, top-query limit            |
| `src/app/features/search-query-log/services/search-query-log-query.util.ts`  | `searchQueryLogListParams`                                                                                        |
| `src/app/features/search-query-log/services/search-query-log-api.service.ts` | `listRecords` over the nested `search/query-log` path                                                             |
| `src/app/features/search-query-log/pages/search-query-log-list-view.ts`      | Columns, filter definitions, `searchFilterChips`, `topQueriesOnPage`                                              |
| `src/app/features/search-query-log/pages/search-query-log-list/*`            | The single screen (component, template, SCSS, spec)                                                               |
| `src/app/features/search-query-log/search-query-log.routes.ts`               | One route — there is no detail endpoint to route to                                                               |

Route registration in `src/app/app.routes.ts` and the nav entry in
`src/app/layout/navigation/nav.config.ts` are integrated centrally, as are the i18n keys — the
copy ships as `admin-dashboard-frontend-documentation/.i18n-fragments/search-query-log.json`
(namespace roots `searchQueryLog` and two `nav` keys).

### Decisions

- **`zeroResultsOnly` is a toolbar toggle, not a popover field.** It is the view a merchandiser
  works from, so it gets the same one-click treatment the payout reconciliation presets get. It
  is carried as the scalar `1` (`$request->boolean(...)` accepts it) and the key is omitted
  entirely when off, because EloquentFilter's `zeroResultsOnly($value)` is a no-op for a falsy
  value anyway.
- **`dateRange` as a `from,to` text pair**, split into `dateRange[0]`/`dateRange[1]` by
  `rangeQueryParams` — the controller keeps the key only when `is_array(...)` and the filter then
  requires exactly two elements, so a comma-joined scalar would be dropped twice over.
- **No sort control**, `sortableColumns` never bound: `getQueryLog()` paginates a fixed
  `latest()` builder.
- **One client-side summary, labelled as such.** "Top _N_ queries on this page" counts only the
  rows the current page returned, grouped case-insensitively on the trimmed query while
  displaying the first spelling seen. Its subtitle names the row count _and_ the matching total,
  so the panel can never be read as a platform ranking — there is no aggregate endpoint to build
  one from.
- **Untrusted input handling.** `query` and every `filters` chip render through Angular
  interpolation inside `<bdi dir="auto">`; nothing uses `innerHTML`. `searchFilterChips()`
  tolerates an object, an array, a bare scalar, `null` and a nested value (JSON-serialized), and
  swallows a circular payload rather than breaking a table cell.
- **No export, no aggregates, no user attribution, no detail route.** None of these exist on the
  endpoint, so none is rendered.

### Tagus screens ported

| Element                                       | Source                                                                                                                                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List card + header count + action row         | `tagus/src/app/dashboard/.../recent-orders` via `app-entity-card`                                                                                                                               |
| Table chrome, mobile card collapse, paginator | `tagus/src/app/tables/*` via `app-data-table`                                                                                                                                                   |
| Toolbar toggle pill and filter popover        | the `app-filter-bar` pill recipe already ported from `tagus/src/app/ui-kit/*` (41 px, 1 px `#b1b5c3`, 8 px radius); the active state uses `--heraBlueColor` as the template's selected pills do |
| Summary strip and chips                       | Tagus muted `#f7f8f7` panel + the hera-blue 10 %-tint badge already used by `app-status-chip`                                                                                                   |

No second palette, type scale, radius or shadow system was introduced.

### Tests

`src/app/features/search-query-log/services/search-query-log-api.service.spec.ts` (8) and
`src/app/features/search-query-log/pages/search-query-log-list/search-query-log-list.component.spec.ts`
(13). Covered: the nested path and verb, exactly the keys the controller copies, `dateRange` as a
two-element array (and a malformed range omitted rather than half-sent), `zeroResultsOnly`
omitted when off, no `search`, no sort params, no `X-Tenant-ID`, 404 → `ApiError.statusCode` via
the real `errorInterceptor`; and on the component: page sizes, absence of `applySort`/`sortState`
and of any enabled sort header or sort select, the exact filter key list, absence of export /
create / detail controls, the zero-results toggle writing `1` and clearing to `null` with
`aria-pressed` reflected, an Arabic query rendered escaped inside `<bdi dir="auto">`, tolerance
of every `filters_json` shape, and the top-queries summary being computed from the page's rows
only and labelled as page-scoped.

Run:

```
npx ng test --ts-config <scoped tsconfig> --include "src/app/features/search-query-log/**/*.spec.ts"
  Test Files  2 passed (2)
       Tests  21 passed (21)
```

A plain `npx ng test --filter search-query` currently fails at **build** time, before any test
runs, on unrelated in-flight work that is untracked in this working tree (`features/reports`,
`features/support-tickets`, `features/notifications`, `features/webhooks`,
`core/api/job-registry.service.spec.ts`). Nothing in `features/search-query-log` appears in that
error list. The run above uses a throwaway `tsconfig` scoped to these specs; it was deleted
afterwards and no tracked configuration was changed.

### Visual verification

**Not performed.** No dev server was run (project policy forbids starting one unprompted), so
light/dark, LTR/RTL, mobile/desktop, keyboard and reduced-motion behaviour were implemented from
the existing ported conventions but **not** observed. In particular the mixed-direction case that
matters most here — an Arabic `query` inside an English table and an English query inside the
Arabic UI — is handled with `<bdi dir="auto">` and logical CSS properties but still needs a real
bidi pass.

### Open questions

- **SEARCH-OPEN-1 — resolved, not open.** `Admin\SearchController::queryLog` reads a `search` key
  and `SearchQueryLogFilter::search()` matches the query text plus the tenant's translated name
  and code. This was briefly implemented as "off", on the strength of this guide's own incomplete
  filter list; the route file wins (AGENTS.md rule 1) and searching the query text is the screen's
  primary use. `search` is now sent by `search-query-log-query.util.ts` and the filter bar renders
  the box. Two service specs pin it: one asserting the param is sent, one asserting it is omitted
  when empty.
- **SEARCH-OPEN-2 (backend).** No aggregate endpoint exists, so the only ranking the UI can offer
  is page-scoped. A `GET search/query-log/top-terms` (grouped `query`, `SUM(result_count = 0)`,
  date-ranged) would turn the honest-but-narrow summary into the merchandising tool this data is
  for.
- **SEARCH-OPEN-3 (frontend).** No related-list tab was registered on tenant detail. The
  relationship is verified (`tenantId` is a real filter and `RELATED_LIST_SCOPE` carries numeric
  filters, so the component already accepts it), but the tab belongs to the tenant detail page's
  own registration in `src/app/features/relationships/related-detail-tabs.ts` and was left out of
  this change's scope.
