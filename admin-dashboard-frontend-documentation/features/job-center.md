# Job Center — Ops (session-scoped export/import registry)

One screen at `/jobs` listing every async export, import validation and report export the
**current browser session** dispatched or rechecked. Verified against source 2026-09-05.

## The constraint that shapes everything

**The admin API exposes no jobs-list endpoint.** Not one of the 377 endpoints returns "my
jobs", "recent jobs" or "jobs for this resource". Two independent mechanisms, neither
enumerable:

- **Standard exports** (Admins, Users, Tenants, Tenant Branches, Tenant Admins, Vendors) are
  addressable only by the id the dispatch call returned:
  `GET /{resource}/export/{job}/status`. There is no index.
- **Report exports** live in a cache key, `reports:export:{uuid}`
  (`Modules/Reports/App/Services/ReportService::cacheKey`). Cache keys cannot be listed, and
  `exportStatus()` `abort(404)`s unless the cached `actor_type`/`actor_id` match the caller.

So the Job Center is a **live activity view, not a history**. It is backed by an in-memory
service, it starts empty on every page load, and the screen says so:

> This list covers exports and imports started in this browser session only. The platform does
> not expose a job history, so reloading the page clears it.

Persisting job ids to `localStorage` was rejected: ids outlive neither the 24-hour report cache
nor the token they were issued under, so a restored list would be a wall of expired rows.

## Files

| Path                                            | Role                                                      |
| ----------------------------------------------- | --------------------------------------------------------- |
| `src/app/core/api/job-registry.service.ts`      | The registry — signals, discriminated union, `actionsFor` |
| `src/app/core/api/job-registry.service.spec.ts` | 13 tests                                                  |
| `src/app/features/jobs/jobs.permissions.ts`     | Route gate (any-of over seven export keys)                |
| `src/app/features/jobs/jobs.routes.ts`          | `/jobs`                                                   |
| `src/app/features/jobs/pages/job-center/*`      | The screen                                                |

## Entry model — a discriminated union, never merged

```ts
type JobRegistryEntry = StandardJobEntry | ReportJobEntry;
```

|              | `kind: 'export' \| 'import'`                 | `kind: 'report-export'`                       |
| ------------ | -------------------------------------------- | --------------------------------------------- |
| status       | `QUEUED PROCESSING COMPLETED FAILED EXPIRED` | `queued processing ready failed`              |
| extra fields | —                                            | `expiresAt` (no URL — downloads go by job id) |
| status copy  | `export.status.*`                            | `reports.export.status.*`                     |

The two status vocabularies are kept in **separate i18n namespaces** deliberately: a shared map
would have to assert `ready ≟ COMPLETED`, an equivalence the backend does not make.

Rows are keyed `kind:jobId`, so an export and an import that happen to share an id stay
distinct, and forty polls of one job update one row.

`actionsFor()` centralises one rule: **an expired job never offers a download.** The file is
gone; a dead link is worse than no link, so `expired` and `failed` offer only re-run.

## Wiring — additive only

`ExportJobService.startAndPoll` / `pollStatus` gained one **optional** option,
`register: { resourceKey, kind }`. When absent, nothing is recorded and the stream is
byte-for-byte the one that shipped. When present, a `tap` mirrors each emitted state into the
registry — a pure side effect that does not touch phases, completion or cancellation.

Preserved exactly, and re-verified by the existing specs:

- the `QUEUED|PROCESSING|COMPLETED|FAILED|EXPIRED` lifecycle and its phase mapping;
- 3-second polling with a 40-poll ceiling and the `timeout` phase;
- download offered only on `COMPLETED`;
- explicit `EXPIRED` handling with a re-run recovery action;
- cancellation via `takeUntilDestroyed(options.destroyRef)` on component destruction.

Call sites:

- `ExportButtonComponent` gained an optional `resourceKey` input, defaulting to
  `filenamePrefix`. The five async export buttons (`admins`, `tenants`, `users`, `vendors`,
  `tenantBranches`) now pass a label key; no other list was touched and no behaviour changed.
- `ImportDialogComponent` derives its `resourceKey` from the first segment of the existing
  `titleKey` (`tenants.import.title` → `tenants`), so **no dialog call site had to change**.
  An explicit `resourceKey` may be supplied on `ImportDialogData`.
- `ReportExportAdapter` registers report jobs in the report shape.

## Fixed gap — background polling drove the global loading bar

`SKIP_GLOBAL_LOADING` was defined in `core/interceptors/loading.interceptor.ts` and had
**zero callers**. Every 3-second `exportStatus` / `importValidationStatus` poll therefore
incremented `LoadingService`, so a queued export pulsed the app-wide indicator for its entire
life and made unrelated navigation look like it was loading.

`CrudApiService.exportStatus` and `.importValidationStatus` now attach
`backgroundPollContext()` (exported from `crud-api.service.ts`), and
`ReportsApiService.exportStatus` uses the same helper. Progress is reported inline instead:
the export button's own status text, and the Job Center's `role="status" aria-live="polite"`
region ("No jobs are running." / "{{count}} job(s) still running."), so screen-reader users get
the same information sighted users read off the rows — not a spinner alone.

## Permission

There is no `jobs.*` ACL group, and inventing one would mean inventing a permission the server
never checks. The route is gated on the **union of the export grants that can put a row on this
screen** (`permissionGuard` treats an array as _any of_):

```
admins.export, users.export, tenants.export, tenant-branches.export,
tenant-admins.export, vendors.export, reports.export
```

Anyone who can queue at least one kind of job can watch the queue; an admin who can queue none
never reaches a screen that would be permanently empty. `tenant-admins.export` is referenced as
a raw generated key rather than through `TENANT_ADMIN_PERMISSIONS`, which deliberately omits
export/import because the frontend defers tenant-admin bulk tooling (D-004) — the ACL key
exists, and a job registered under it must not be invisible.

The report status route needs **no** permission (`middleware('auth:admin-api')` only), so
polling from this screen is gated on nothing beyond the route itself; ownership is enforced
server-side by the `actor_id` check.

## Actions

- **Report jobs** can be driven from here: recheck (re-polls `GET /reports/exports/{jobId}`)
  and download (`GET /reports/exports/{jobId}/download` — the fixed authenticated path composed
  from the job id; the registry never stores a URL). A failed download demotes the row to
  `expired`.
- **Standard exports cannot.** Their file is built from the originating list screen's live
  filters, which the registry deliberately does not copy; re-running here would silently
  produce a differently-filtered file. The row says so instead.
- **Dismiss** removes one row; **Clear finished** removes terminal rows only.

## Tagus references

- `tagus/src/app/tables/` — the `tagus-mat-table` row/heading treatment for the job table.
- `tagus/src/app/ui-kit/` — buttons (via the app's `app-action-button` port).
- Existing app port: `app-entity-card` header + count, `app-empty-state`, and the
  informational-callout treatment used by `commission-reports`.

## Tests

`src/app/core/api/job-registry.service.spec.ts` — 13 tests:

- starts empty (there is no backend list to seed it from);
- accumulates across resources within the session;
- upserts a job in place across polls and stamps `completedAt` on a terminal phase;
- keeps an export and an import with the same job id apart;
- `clearFinished` keeps running jobs;
- report entries keep lowercase status + `expiresAt` and carry **no URL** (downloads are
  addressed by job id); standard entries keep uppercase status and carry no download url;
- an expired job offers only re-run; a timeout offers recheck + re-run;
- `ExportJobService` records **nothing** without opt-in;
- with opt-in, the public phase sequence is unchanged (`starting → polling → ready`) and one
  row is recorded;
- a destroyed host stops the poll, so no further row appears;
- **the global loading bar is not driven by polling** — with `loadingInterceptor` installed, a
  normal list call increments `LoadingService` while both status polls do not, and both carry
  `SKIP_GLOBAL_LOADING`.

Run output:

```
ng test --filter "JobRegistryService"    Test Files 1 passed | Tests 13 passed
ng test --filter job                     Test Files 14 passed | Tests 20 passed

regression (unchanged behaviour):
ng test --filter export                  Test Files 55 passed | Tests 100 passed
ng test --filter "ExportButtonComponent" Test Files  2 passed | Tests  19 passed
ng test --filter "ExportJobService"      Test Files  2 passed | Tests  13 passed
ng test --filter "ImportDialog"          Test Files  1 passed | Tests  19 passed
ng test --filter "CrudApiService"        Test Files  1 passed | Tests   7 passed
ng test --filter "ListComponent"         Test Files 37 passed | Tests 477 passed
```

## Visual verification

**Not performed.** No dev server was started (the project forbids it unless asked), so this
screen has **not** been observed in light/dark, LTR/RTL, or at mobile width. Compensating
measures: tokens only for colour and spacing; logical properties throughout; the job id is
`dir="ltr"` inside a monospace cell that wraps rather than stretching the row; the table
scrolls horizontally rather than overflowing; the live region is text, so it is legible without
colour; every action is a real `<button>` via `app-action-button`, so focus and keyboard
activation come from the shared port.

## Open questions

- **Import jobs have no status route.** `POST /{resource}/import` is fire-and-forget; only
  `import/validate/{job}/status` exists. So an `import` row can only ever reflect the
  _validation_ job, never the import itself. Surfacing real import progress needs a backend
  status route.
- **Cross-tab visibility.** Two tabs each see only their own jobs. A `BroadcastChannel` would
  share them within one browser, but not across devices, and would still not be a history —
  deferred rather than half-solved.
- **A durable job history requires a backend change**: a per-actor jobs index (or at minimum
  `GET /reports/exports` scoped to the caller). Recorded here rather than simulated.
