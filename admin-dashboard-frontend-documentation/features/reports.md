# Reports — Ops (snapshot reads + queued JSON exports)

Cross-tenant platform reports in ten fixed types. Reads are synchronous snapshots (fast, and
**never 404** — an unavailable report says so in-band); exports are queued jobs with a UUID and
a 24-hour life, downloaded as a private JSON artifact through the same authenticated API.
Verified against source 2026-11-19 (private-export contract).

## Backend contract (verified against source)

`Modules/Reports/routes/admin-api.php` — four routes; permissions in the controller
constructor per action:

| Verb | Path                                             | Permission                    | Notes                             |
| ---- | ------------------------------------------------ | ----------------------------- | --------------------------------- |
| GET  | `/api/admin/v1/reports/{type}`                   | `reports.show`                | Synchronous snapshot read         |
| POST | `/api/admin/v1/reports/{type}/export`            | `reports.export`              | Queues a job, returns `{job_id}`  |
| GET  | `/api/admin/v1/reports/exports/{jobId}`          | **auth only — no permission** | Job status (lowercase vocabulary) |
| GET  | `/api/admin/v1/reports/exports/{jobId}/download` | `reports.export`              | Streams the private JSON artifact |

- **The ten `{type}` values** (fixed map, `ReportsServiceProvider.php:50`): `revenue`, `orders`,
  `inventory`, `coupons`, `payments`, `shipping`, `products`, `users`, `refunds`, `profit`.
  They are **not an enum** — hand-write the union and the nav.
- **Unknown type is a 200, not a 404**: the payload is
  `{ report_type, available: false, reason: 'not_yet_available' }`. A not-yet-implemented report
  and a typo render identically — validate `type` client-side against the union first.
- Query params (only these): `period` — `daily | weekly | monthly` (default granularity via
  `period()` validation; anything else → **422** via `abort`), `from` / `to` — `Y-m-d`,
  `from <= to` enforced, else **422**; defaults: from = today 00:00, to = from. The platform
  admin may add **`?tenantId=`** as an optional report query filter (validated 422 against
  existing tenants); absent means platform-wide.

## Report payload

A **flat aggregate object** — no date bucketing, no row list, no pagination (exception:
`products` embeds `top_products`, ≤ 10 rows). Keys vary per type but follow the conventions:

- **Money is a bcmath string (2dp)**: `paid_total`, `refunded_total`, `net_revenue`,
  `discount_total`, `gross_sales`, `net_sales`, `commission_earned`, `platform_profit`,
  `vendor_payable`, `credit_note_total`, per-product `revenue`/`refunded`, … String end-to-end.
- Status/destination breakdowns arrive as maps keyed by **lowercased enum names**
  (`by_status: { "succeeded": 12, … }`) — plain strings, not enums; tolerate unknown keys.
- Reads hit the `commerce_report_snapshots` table maintained by a scheduled nightly job
  (01:00, fanned out per tenant). A snapshot miss → `available:false` — the UI should say
  "not generated yet", not "error".

## Export lifecycle (third export variant — plan §6.5)

1. `POST /reports/{type}/export` (same `period`/`from`/`to` params) → **200 `{ "job_id": "<uuid>" }`**.
2. Poll `GET /reports/exports/{jobId}` → the durable export row
   `{ status, actor_type, actor_id }` with `status ∈ queued | processing | ready | failed`
   (plain strings — **not** the §6.5-A `QUEUED|PROCESSING|…` names and **not** an enum).
   When `ready` it adds **`expires_at`** (dispatch + 24h). When `failed` it may add a server
   **`reason`** (`definition_changed`, `access_revoked`). There is **no `download_url`** on
   this contract.
3. Download `GET /reports/exports/{jobId}/download` — same guard, `reports.export` permission,
   `Cache-Control: private, no-store` JSON attachment. The client composes this **fixed path
   from the job id**; it never follows a URL from a payload and never renders a public anchor.
   (The same route also serves cohort exports through their dedicated contract — shared URL,
   compatible by design.)
4. **Actor-scoped**: the status and download endpoints **404** for a `jobId` requested by a
   _different_ admin, for an expired artifact, or for a stored tenant filter that no longer
   resolves; **403** means a missing `reports.export` permission; **401** is unauthenticated.
   Status is auth-only by design; ownership is the security boundary.
5. The `tenantId` filter is **frozen at enqueue**: the stored filter authorizes the artifact,
   and status/download re-check only job + actor. A scope/period/filter change on screen
   therefore resets the export UI rather than re-presenting an artifact built from previous
   filters.
6. Job runs on the **`exports`** queue (`ExportReportJob` / `ExportTenantReportJob`).

## Constraints

1. `<app-export-button mode="async">` fits, but with custom polling: status names differ from
   §6.5-A, the payload is the durable export row, and `EXPIRED` never appears — expiry just
   404s. Handle the 404 as "expired — run it again".
2. Reports are cross-tenant platform-wide reads; `?tenantId=` is an optional **query filter**
   supplied by the tenant-scope interceptor on snapshot reads and the export enqueue only —
   never `X-Tenant-ID`, and never re-attached to status/download (job + actor decide there).
3. Flat aggregates → KPI-card layouts (`commissions.md`/`loyalty.md` pattern), not data-tables
   (except `top_products`).
4. `documentation/modules/reports.md` agrees on the routes, the ten types, the
   `not_yet_available` semantics, the `exports` queue and 24h availability — no drift.

---

## Implementation (shipped)

### Files

| Path                                                         | Role                                                                                                                                                        |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/features/reports/reports.types.ts`                  | Ten-type union + `isReportType`, three-value period union, range validation, tolerant `parseReportResponse`, money/breakdown field sets, `toReportSections` |
| `src/app/features/reports/reports.permissions.ts`            | `reports.show` / `reports.export`, both generated keys                                                                                                      |
| `src/app/features/reports/reports.routes.ts`                 | `/reports` (hub) and `/reports/:type`                                                                                                                       |
| `src/app/features/reports/services/reports-api.service.ts`   | The three routes; **not** a `CrudApiService`                                                                                                                |
| `src/app/features/reports/services/report-export.adapter.ts` | The **third** export state machine, separate from `ExportJobService`                                                                                        |
| `src/app/features/reports/pages/report-index/*`              | Tagus card grid over the ten types                                                                                                                          |
| `src/app/features/reports/pages/report-view/*`               | KPI/snapshot screen + export controls                                                                                                                       |

### Routes consumed

`GET /reports/{type}` (`reports.show`), `POST /reports/{type}/export` (`reports.export`),
`GET /reports/exports/{jobId}` (auth middleware; service checks current export access),
`GET /reports/exports/{jobId}/download`
(`reports.export`). `?tenantId=` is a query filter on reads and enqueue only; no `X-Tenant-ID`;
no pagination.

### Decisions

- **The union is checked before the request.** An unknown type answers **200**
  `available:false` — byte-identical to a real report whose nightly snapshot has not been
  written. Only a client-side check can separate "no such report" (not-found state) from
  "not generated yet" (empty state). Nothing is requested for an unknown type.
- **`available:false` is never an error.** It renders `app-empty-state`, not
  `app-error-state`, and never a 404 page.
- **Flat aggregates → `app-stat-card` tiles.** `toReportSections` splits the payload into
  scalar metrics, breakdown maps and `top_products`. **Unknown keys are kept**, labelled by
  humanizing the key when `reports.fields.*` has no copy — a new SQL column appears rather
  than vanishing.
- **Breakdown buckets are opaque strings.** `by_status`/`by_provider`/`by_destination` are
  keyed by lowercased enum _names_ (and by a bare integer when an enum lost a case), so no
  generated label map applies. Unmapped buckets are humanized, never dropped.
- **Money is printed verbatim.** No pipe, no `parseFloat`, no grouping. Pinned by a spec that
  asserts `1200.50` renders and `1,200.5` does not.
- **The period control is a three-value segmented control**, because
  `ReportController::period()` `abort(422)`s on anything else.
- **The range is atomic and ordered**, mirroring the controller's
  `abort_unless(... $start <= $end, 422)`; a half-filled or inverted range is a form state,
  not a round trip.

### Export lifecycle — why it is its own adapter

`ReportExportAdapter` deliberately does not reuse `ExportJobService`:

|           | §6.5-A (Admins, Users, …)                    | Reports                                              |
| --------- | -------------------------------------------- | ---------------------------------------------------- |
| statuses  | `QUEUED PROCESSING COMPLETED FAILED EXPIRED` | `queued processing ready failed`                     |
| expiry    | explicit `EXPIRED` status                    | a **404** on the status route                        |
| download  | `GET …/export/{job}/download`, a spreadsheet | `GET reports/exports/{jobId}/download`, private JSON |
| ownership | permission-gated                             | current export access + actor; mismatch ⇒ 404        |

`parseExportJobStatus` would throw on the first poll, and the `EXPIRED` branch would never
fire. The adapter keeps lowercase statuses end to end and maps **any** 404 (expired, unknown,
another admin's) to `phase: 'expired'` with a re-run action and **no download link**.

The artifact is fetched by **job id** on the fixed authenticated path
(`reports/exports/{jobId}/download`) through the ordinary `ApiClient`/interceptor pair — the
status payload has no URL to follow, and none is ever rendered as an anchor. A period, date
range, report-type or (page-reload) scope change resets the export UI so a stale artifact can
never be presented under new filters; a failed export surfaces the server `reason` via
`reports.export.reason.*` copy with a generic fallback.

### Tagus references

- `tagus/src/app/dashboard/` card compositions → `app-stat-card` KPI grid (already ported).
- `tagus/src/app/tables/` → the `top_products` and breakdown tables (`tagus-mat-table`).
- `tagus/src/app/ui-kit/` button-group → the three-value segmented period control.
- Existing app port: `features/commissions/pages/commission-reports` is the direct precedent
  for a flat-aggregate finance screen (KPI tiles + plain arrays, no pager).

### Tests

`src/app/features/reports/services/reports-api.service.spec.ts` — 15 tests: three paths and
verbs; only `period`/`from`/`to` serialized; no `tenantId`; no `X-Tenant-ID`; union checked
before any request; inverted range rejected client-side; `available:false` surfaces as an
unavailable state; POST → poll → ready; lowercase statuses parsed and an uppercase one
**rejected**; 404 propagated for expired/re-run; authenticated JSON download; credential
withheld from a foreign origin; poll carries `SKIP_GLOBAL_LOADING`.

`src/app/features/reports/pages/report-view/report-view.component.spec.ts` — 6 tests: exactly
three period buttons; money verbatim; `top_products` table; unknown `by_status` buckets kept;
`available:false` renders the empty state not the error state; unknown type renders not-found
with **zero** requests.

Run output:

```
ng test --filter "ReportsApiService"   Test Files 1 passed | Tests 15 passed
ng test --filter "ReportViewComponent" Test Files 1 passed | Tests  6 passed
```

### Visual verification

**Not performed.** No dev server was started (the project forbids it unless asked), so the
light/dark, LTR/RTL and mobile/desktop rendering of these two screens has **not** been
observed. What was done instead: every colour, radius and spacing value comes from existing
theme tokens; all directional properties are logical (`margin-inline-start`,
`border-inline-start`, `text-align: start`); the chevron is mirrored under `[dir='rtl']`;
numeric cells are `<bdi dir="ltr">` and text is `dir="auto"`; hover transitions are colour-only
and disabled under `prefers-reduced-motion`; focus rings are explicit on the segmented control
and the hub tiles.

### Backend limitations and open questions

- **Which report types return `not_yet_available` cannot be known statically.** Availability
  is per `(tenant, type, granularity, period_start, period_end)` row in
  `commerce_report_snapshots`, written by a nightly 01:00 job. All ten types have a generator,
  so none is permanently unavailable — any of them can be unavailable for a given period. The
  UI therefore never hard-codes an "unsupported report" list.
- **No report list endpoint.** The ten types are transcribed from
  `ReportsServiceProvider::register()`; there is nothing to generate from and nothing to fetch.
- **`period` does not change the aggregate.** `DatabaseReportGenerator` uses only
  `periodStart`/`periodEnd`; `granularity` is part of the snapshot _key_, not the query. So
  switching period changes **which snapshot row is looked up**, not how the figures are
  bucketed. Open question: whether the nightly job writes weekly/monthly rows at all, or only
  `daily` — if only `daily`, the weekly and monthly segments will always report
  `not_yet_available`. Not answerable from `GenerateReportsSnapshotsJob` alone at the level
  read here.
- **Downloads are addressed, never linked.** The status payload carries `expires_at` (ready)
  and `reason` (failed) but no URL of any kind; the fixed download path is composed from the
  job id and served under the same auth + `reports.export` middleware with
  `Cache-Control: private, no-store`.
