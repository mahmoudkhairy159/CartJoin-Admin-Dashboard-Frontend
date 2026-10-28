# Audit Logs — Ops (read-only)

Cross-tenant audit trail over Spatie activity-log records: list, show, and a **JSON-capped
export that is not a file download**. Verified against source 2026-09-04.

## Backend contract (verified against source)

`Modules/AuditLog/routes/admin-api.php` — three GETs; `auth:admin-api` on the group,
permissions in the controller constructor:

| Verb | Path                              | Permission          |
| ---- | --------------------------------- | ------------------- |
| GET  | `/api/admin/v1/audit-logs`        | `audit-logs.show`   |
| GET  | `/api/admin/v1/audit-logs/export` | `audit-logs.export` |
| GET  | `/api/admin/v1/audit-logs/{id}`   | `audit-logs.show`   |

ACL: exactly those two keys. Strictly read-only — no write routes or FormRequests exist in the
module at all. Unknown id → **404**.

## Behaviour

- `per_page` default 15; eager-loads `subject`/`causer` **but never serializes them** (only the
  morph type/id columns cross the wire).
- Filters (`AuditLogFilter`, camelCase): `search` (description/log_name/event/subject_type LIKE),
  `event`, `subjectType`, `subjectId`, `causerType`, `causerId`, `dateRange[2]`.
  **`tenantId` exists in the filter class but the admin controller strips it**
  (`$request->except(['tenant_id'])`) — the platform audit view is deliberately tenant-blind, so
  this screen has **no tenant filter and no tenant column filter param**; rows still carry
  `tenant_id` for display.
- No enums: `log_name`, `event`, `description` are free strings from the Spatie logger. Don't
  invent chip taxonomies from sample data — group client-side and tolerate new values.

## Response shape

`AuditLogResource`: `id`, `tenant_id`, `log_name`, `description`, `event`, `batch_uuid`,
`subject_type`, `subject_id`, `causer_type`, `causer_id`, `properties` (redacted JSON —
`auditlog.redacted_fields` is applied at write time; treat as untyped), `created_at`,
`updated_at`.

- **`subject_type`/`causer_type` are raw PHP FQCNs** (e.g. `Modules\User\App\Models\User`).
  Same policy as `orders.md`'s actors: never render them; map basename → label client-side via
  the shared `auditEntityType()` helper.
- `properties` is the interesting payload (old/new values). Render through the generic JSON
  viewer (`commissions.md`'s), not a fixed field list — its shape varies by event.

## The export that isn't

`GET /audit-logs/export` runs the **same filtered query, caps at 10,000 rows, and returns JSON
in the standard envelope** (`AuditLogResource::collection` inside `successResponse`) — **no CSV,
no stream, no job, no download**. It is neither of the plan §6.5 patterns (A: async job; B: sync
file stream); it's pattern B's route with pattern A's data. `<app-export-button>` does not apply —
build a "load up to 10k as JSON" affordance (or skip the button and rely on list filters), and do
not offer a file download that doesn't exist. Flag **AUDIT-OPEN-1** to the backend: either stream
a real CSV or rename the endpoint.

## Constraints

1. Read-only: no mutation UI anywhere.
2. Fixed sort (latest first via the repository); no sort controls beyond the base whitelist
   behaviour if forwarded — verify before rendering headers.
3. No `X-Tenant-ID`; and uniquely, **no `?tenantId=` either** (stripped server-side).
4. Recording is async (`PersistAuditLogJob`, queued) — a just-completed admin action may take a
   beat to appear; don't build "assert your own action appears" e2e steps without a retry.
5. `documentation/modules/audit-log.md` agrees on routes, keys, and the no-write rule; it does not
   mention that export is JSON-capped — the code above is authoritative.

## Implementation

### Files

| File                                                             | Role                                                                                                                 |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `src/app/domain/models/audit-log.model.ts`                       | `AuditLogResource`'s 13 fields; `properties` is `unknown`, both morph types are documented as never-renderable FQCNs |
| `src/app/features/audit-logs/audit-logs.permissions.ts`          | `show` + `export`, the two ACL keys                                                                                  |
| `src/app/features/audit-logs/models/audit-log-filters.model.ts`  | `AuditLogFilters`, the filter spec, empty sortable list, page sizes, `AUDIT_LOG_EXPORT_ROW_CAP = 10000`              |
| `src/app/features/audit-logs/audit-log-display.util.ts`          | FQCN → basename → key → label/destination; `auditEventVariant`                                                       |
| `src/app/features/audit-logs/services/audit-log-query.util.ts`   | `auditLogListParams` / `auditLogExportParams`                                                                        |
| `src/app/features/audit-logs/services/audit-logs-api.service.ts` | `listRecords`, `show` (inherited), `loadExportRows`                                                                  |
| `src/app/features/audit-logs/pages/audit-log-list-view.ts`       | Columns + filter definitions + `auditTenantLabel`                                                                    |
| `src/app/features/audit-logs/pages/audit-log-list/*`             | List screen (component, template, SCSS, spec)                                                                        |
| `src/app/features/audit-logs/pages/audit-log-detail/*`           | Detail screen (component, template, SCSS)                                                                            |
| `src/app/features/audit-logs/audit-logs.routes.ts`               | `''` (list) + `:id` (detail), both behind `audit-logs.show`                                                          |

Route registration in `src/app/app.routes.ts` and the nav entry in
`src/app/layout/navigation/nav.config.ts` are integrated centrally, as are the i18n keys — the
copy ships as `admin-dashboard-frontend-documentation/.i18n-fragments/audit-logs.json`
(namespace roots `auditLogs` and two `nav` keys) rather than as edits to the catalogues.

### Decisions

- **No tenant filter, tenant column.** `AuditLogFilter::tenantId()` exists but the admin
  controller calls `listForAdmin($request->except(['tenant_id']))`, so the filter spec omits
  `tenantId` entirely and `auditLogListParams` never emits it. The owning tenant is still a
  column (plan §5.2), rendered "Platform" for the nullable `tenant_id`, and the "All tenants"
  badge is unconditional because scope here is a property of the endpoint, not of a filter.
- **No sort affordance.** `sortableColumns` is never bound, so every `mat-sort-header` renders
  disabled and no `sortBy`/`sortDirection` ever reaches the URL or the wire.
- **Free strings stay free.** `event` renders as a `app-status-chip` whose variant is derived by
  a `switch` that returns `neutral` for anything it does not recognise, so a new logger verb
  degrades to the default badge instead of breaking. No enum was invented and none exists.
- **FQCNs never render.** `auditTypeLabel()` reduces `Modules\Product\App\Models\Product` to a
  translated label when the catalogue has one and to a humanized basename otherwise. The link is
  a separate decision: `auditTypeDestination()` composes the shared `auditEntityType()` through
  `resolve-actor-entity-type`, so only `admin` / `tenant_admin` / `vendor_admin` / `user` become
  anchors, and `app-entity-link` further hides the anchor when the operator lacks that
  destination's generated show permission.
- **`properties` through `app-json-viewer`.** Top-level scalars become labelled rows, anything
  nested pretty-prints. Only `attributes` and `old` get feature labels; every other key
  humanizes. No fixed field list anywhere.

### Tagus screens ported

| Element                                                | Source                                                                                                                                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List card + header count + action row                  | `tagus/src/app/dashboard/.../recent-orders` via the app's `app-entity-card`                                                                                                                 |
| Table chrome, mobile card collapse, paginator          | `tagus/src/app/tables/*` via `app-data-table`                                                                                                                                               |
| Toolbar pill (the load action), popover filters, chips | `tagus/src/app/ui-kit/*` recipe already ported into `app-filter-bar` (41 px, 1 px `#b1b5c3`, 8 px radius) — the load button reuses that exact recipe so it does not read as a competing CTA |
| Detail header, fact list, badges                       | `tagus/src/app/pages/*` via `app-detail-page` / `app-detail-header` / `entity-detail__facts`                                                                                                |
| Inline notice strip (export panel)                     | Tagus muted `#f7f8f7` header strip, the same surface `app-filter-bar`'s popover header uses                                                                                                 |

No new palette, type scale, radius or shadow system was introduced; dark theme and
`prefers-reduced-motion` overrides follow the existing feature SCSS convention.

### Tests

`src/app/features/audit-logs/services/audit-logs-api.service.spec.ts` (9) and
`src/app/features/audit-logs/pages/audit-log-list/audit-log-list.component.spec.ts` (16).
Covered: the three paths and verbs, full query serialization, `dateRange` as a real two-element
array, **no `tenantId` even when one is forced onto the query object**, no sort params, no
`X-Tenant-ID` on any of the three routes, 404 → `ApiError.statusCode === 404` through the real
`errorInterceptor`, the export's paging-free params and its non-array fallback; and on the
component: page sizes, absence of `applySort`/`sortState` and of any enabled sort header, the
exact filter key list with `tenantId` absent, the tenant column and the platform-scope label,
**no `Modules\` or `App\Models` anywhere in the rendered DOM**, destination mapping, the load
affordance and its loading/ready/capped/error states, permission gating of the load action, and
invalidation of a loaded set on filter change.

Run:

```
npx ng test --ts-config <scoped tsconfig> --include "src/app/features/audit-logs/**/*.spec.ts"
  Test Files  2 passed (2)
       Tests  25 passed (25)
```

A plain `npx ng test --filter audit` currently fails at **build** time, before any test runs, on
unrelated in-flight work that is untracked in this working tree (`features/reports`,
`features/support-tickets`, `features/notifications`, `features/webhooks`,
`core/api/job-registry.service.spec.ts`). Nothing in `features/audit-logs` appears in that error
list. The run above uses a throwaway `tsconfig` whose `include` is scoped to these specs so the
whole-project spec program is not type-checked; that file was deleted afterwards and no tracked
configuration was changed.

### Visual verification

**Not performed.** This work was done without a running dev server (project policy forbids
starting one unprompted), so light/dark, LTR/RTL, mobile/desktop, keyboard and reduced-motion
behaviour were implemented from the existing ported conventions but **not** observed. The SCSS
carries the dark-theme, RTL-safe (logical properties only), `prefers-reduced-motion` and
767 px-breakpoint blocks the other read-only lists use; each still needs a real pass.

### Open questions

- **AUDIT-OPEN-1 (backend).** `GET /audit-logs/export` is named "export" but returns
  `AuditLogResource::collection` inside `successResponse` capped at 10,000 rows — no CSV, no
  stream, no job, no `Content-Disposition`. It matches neither plan §6.5 pattern, so
  `<app-export-button>` is unusable and the screen ships an honest "load up to 10,000 matching
  entries" action plus a browser-side JSON save. **Ask the backend to either stream a real CSV or
  rename the endpoint.** Until then no file-download control may be rendered here.
- **AUDIT-OPEN-2 (backend).** The controller strips the snake_case `tenant_id` while the filter
  method is the camelCase `tenantId` — so a client that sent `?tenantId=` would in fact narrow by
  tenant, defeating the stated tenant-blindness. The frontend deliberately does not exploit this.
  Confirm the intent and fix the guard on the backend side.
- **AUDIT-OPEN-3 (frontend).** No related-list tab was registered. Scoping the audit list to a
  record needs `subjectType` (a raw FQCN **string**) _and_ `subjectId` together, but
  `RELATED_LIST_SCOPE` carries `Record<string, number>` only, so a tab would silently drop the
  type half and show every model's entries for that id. Needs either a widened scope contract or
  a backend morph alias before an "Audit trail" tab can be added to entity detail pages.
- **AUDIT-OPEN-4 (product).** `auditLogs.entityTypes.*` covers the models this dashboard
  implements; everything else humanizes its basename. That is safe but untranslated for Arabic
  operators on unusual models. Extend the map as new subjects start logging.

## AUDIT-OPEN-1 closed (2026-09-10)

`GET /audit-logs/export` is now a real synchronous export (C4 pattern B). Backend:
`Modules/AuditLog/App/Exports/AuditLogsExport.php` (extends `BaseExportFile`; the query is
`AuditLogService::listForAdmin($filters)` without the `subject`/`causer` eager-loads, chunked
at 1,000) and `Admin\AuditLogController::export()` (`Excel::download`, `.xlsx`, `400`
`auditlog::app.export-empty` when nothing matches; `page`/`per_page`/`tenant_id` stripped).
The 10,000-row cap and the JSON envelope are gone.

Frontend: `AuditLogsApiService.exportFile(query)` → `downloadSyncExport(auditLogExportParams)`;
the list renders `<app-export-button mode="sync" [api]="exportApi" filenamePrefix="audit_logs_export">`
behind `audit-logs.export`. `loadExportRows`, `saveLoadedRows`, the export panel, its SCSS and
`AUDIT_LOG_EXPORT_ROW_CAP` usage are removed. The section "The export that isn't" above is
historical. Specs: `audit-logs-api.service.spec.ts` (blob GET, no paging keys) and
`audit-log-list.component.spec.ts` (button present in sync mode, hidden without the key).
