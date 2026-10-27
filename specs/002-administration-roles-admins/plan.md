# Implementation Plan: Administration — Roles & Admins

**Branch**: `002-administration-roles-admins` | **Date**: 2026-08-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-administration-roles-admins/spec.md`

## Summary

Deliver the Administration sidebar group with full Roles and Admins CRUD against the live
`admin-api` Admin module, plus the shared CRUD building blocks (data table, filter bar, permission
matrix, translatable input, entity select, export/import) that every later feature clones.

Technical approach: two lazy feature areas (`features/roles`, `features/admins`), each with a typed
API service extending a **corrected** `CrudApiService` (its `update()` currently POSTs; the Admin
routes declare `PUT`). List state is derived from the URL query — no store. Server-side pagination
via `per_page`/`page`; **no sorting**, because the endpoints accept none. Roles use a nested
per-locale `FormGroup` so Laravel's dotted `en.name` 422 keys map with no alias table. Admin
create/update send JSON normally and `multipart` + `_method=PUT` only when an avatar is attached.
Export is an async job polled at 3 s with a terminal-status stop and destroy teardown.

## Technical Context

**Language/Version**: TypeScript 5.x, Angular 22.1 (standalone, zoneless, `bootstrapApplication`)

**Primary Dependencies**: Angular Material (M3 `mat.theme()`), `@ngx-translate/core`, RxJS (HTTP
boundary only), SCSS. No new runtime dependency is introduced by this feature.

**Storage**: None client-side beyond the existing `token.storage.ts`. Session-scoped in-memory
caches for the permission catalogue and role dropdown; entity lists are never cached.

**Testing**: Vitest via `@angular/build:unit-test` (`ng test`, single file `ng test --filter <pattern>`)

**Target Platform**: Evergreen browsers, desktop and mobile widths, light/dark, LTR/RTL

**Project Type**: Single-page admin web application (frontend only; backend is a read-only reference)

**Performance Goals**: Feature areas lazily loaded — nothing enters the initial bundle. Lists render
one server page (default 10). Derived state via signals/computed. Polling capped at 3 s × 40.

**Constraints**: No `any` in exported signatures; no non-null assertions to silence types; no
`HttpClient` in components; no storage access outside `token.storage.ts`; no hand-written enum values
or permission keys; permission keys never parsed; no `X-Tenant-ID`.

**Scale/Scope**: 2 feature areas, 6 routed screens, 2 API services + 1 catalogue service, 8 new
shared building blocks, 223 permission keys in the matrix, ~15 endpoints.

## Constitution Check

_GATE: evaluated before Phase 0 and re-evaluated after Phase 1 design._

| Principle                              | Gate                                                                                                                                     | Initial | Post-design | Evidence                                                                                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **I. Code Quality Is Explicit**        | Components delegate; feature services own all HTTP; no `any`; generated enums/keys imported                                              | PASS    | PASS        | Two services extend `CrudApiService`; `RolePermissionType` and `PermissionKey` imported from generated files; catalogue `key` kept as opaque `string`, never parsed (research R6) |
| **II. Tests Define Expected Behavior** | Service tests assert paths **and verbs** vs route file; component tests for every list and form                                          | PASS    | PASS        | Assertion lists in both contract files; poll teardown tests with fake timers (research R18). No planned gaps                                                                      |
| **III. UX Consistency**                | Shared building blocks; loading/empty/error/permission-denied on every data view; confirm on destructive; 422 mapped; 403/404/429 policy | PASS    | PASS        | Building blocks in Phase 2 below; `errorInterceptor` already implements the 403/404/429 policy; `unsavedChangesGuard` and `ConfirmDialog` reused                                  |
| **IV. Performance Budgets**            | Lazy routes; server-side paging; signals; explicit teardown; declared poll interval                                                      | PASS    | PASS        | `loadChildren` for both areas; no new dependency; poll declared 3 s / terminal-or-40 / `takeUntilDestroyed` (research R12)                                                        |
| **V. Tenant Boundaries**               | No `X-Tenant-ID`; filter state in URL                                                                                                    | PASS    | PASS        | Both resources are platform-scoped with no `tenant_id`; no owning-tenant column applies; filters in URL (research R5). A `no-tenant-header` spec already exists                   |

**Result: PASS — no violations to justify.** One deviation from the _spec_ (not the constitution)
and three open items are tracked below.

### Deviations from spec

**D-1 — "Last sign-in" is a detail-only field.** FR-021 lists last sign-in as an Admins list column,
but `BaseAdminResource` (the list serializer) omits `last_login_at`, `birth_date`,
`login_attempts`, and `last_failed_login_at` — only `AdminResource` (detail) includes them. The list
shows `created_at` in that column slot; last sign-in appears on the detail screen. Adding it to the
list would require a backend Resource change. `spec.md` FR-021 should be amended by `/speckit-tasks`
or accepted as-is with this note.

### Open items carried forward

- **OPEN-1** (from spec): no server-side sorting. Backend recommendation only; does not block. If
  implemented later, `applySorting` needs a server-side column whitelist — it passes `$sortBy`
  straight into `orderBy()`.
- **OPEN-2**: **RESOLVED** by user decision — `POST` + `_method=PUT` multipart for image-carrying
  admin updates; plain `PUT` JSON otherwise. Backend documentation and feature tests for this are
  recorded as follow-ups in that repository and are **not** performed here (read-only reference).
- **OPEN-3** (new): the import-validation `preview` payload is the job's `stats_snapshot`, whose keys
  are set by `GenerateAdminsImportPreviewJob`/`AdminsImportPreview` and are not pinned in a Resource.
  The preview renders defensively as labelled key/value rows over whatever arrives. Verify against a
  real preview during implementation and tighten the type if it proves stable.
- **OPEN-4** (new): the Admin module's job-status endpoint returns 400 for both an expired job and
  an unowned/missing job with no distinguishing code or field, so the client cannot tell them apart
  and treats any polling error as terminal-with-re-run; recommend the backend add a distinguishing
  code.

## Project Structure

### Documentation (this feature)

```text
specs/002-administration-roles-admins/
├── plan.md              # This file
├── spec.md              # Phase -1 output (/speckit-specify)
├── research.md          # Phase 0 output — 18 decisions, each traced to backend source
├── data-model.md        # Phase 1 output — read models, payloads, queries, transitions
├── quickstart.md        # Phase 1 output — runnable verification guide
├── contracts/
│   ├── roles-api.md     # Roles + Permissions endpoints, payloads, errors, test assertions
│   └── admins-api.md    # Admins CRUD, status actions, export/import, test assertions
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code (repository root)

```text
src/app/
├── core/
│   ├── api/
│   │   ├── crud-api.service.ts           # MODIFIED — update() PUT; add updateMultipart()
│   │   └── export-job.service.ts         # NEW — generic async job poll + download
│   └── models/
│       └── export-job.model.ts           # NEW — ExportJobStatus union, phases
├── domain/models/
│   ├── role.model.ts                     # MODIFIED — + RoleDetail, RoleTranslation, AuditActor
│   ├── admin.model.ts                    # MODIFIED — + AdministratorListItem
│   ├── dropdown-option.model.ts          # NEW
│   └── permission-catalogue.model.ts     # NEW
├── shared/components/
│   ├── data-table/                       # NEW — MatTable, server-side, stacked cards under md
│   ├── filter-bar/                       # NEW — search + filters bound to URL query
│   ├── translatable-input/               # NEW — {locale}.name / {locale}.description
│   ├── permission-matrix/                # NEW — grouped checkboxes over the catalogue
│   ├── entity-select/                    # NEW — /list-dropdown autocomplete
│   ├── export-button/                    # NEW — async job UI
│   ├── import-dialog/                    # NEW — file picker + client limits + preview
│   └── not-found-state/                  # NEW — inline 404 state (distinct from the 404 route)
├── shared/utils/
│   └── list-query.ts                     # NEW — URL <-> query parsing shared by both lists
├── layout/navigation/
│   └── nav.config.ts                     # MODIFIED — + Administration group
├── features/roles/
│   ├── roles.routes.ts
│   ├── services/roles-api.service.ts
│   ├── services/permissions-api.service.ts   # GET /permissions, session-cached
│   ├── models/{role-filters,role-payload}.model.ts
│   └── pages/{role-list,role-form,role-detail}/
├── features/admins/
│   ├── admins.routes.ts
│   ├── services/admins-api.service.ts
│   ├── models/{admin-filters,admin-payload}.model.ts
│   └── pages/{admin-list,admin-form,admin-detail}/
└── app.routes.ts                         # MODIFIED — + /roles and /admins lazy children

public/i18n/{en,ar}.json                  # MODIFIED — new `roles`, `admins`, `table`, `export` trees
admin-dashboard-frontend-documentation/features/{roles,admins}.md  # NEW — required by plan §13
```

**Structure Decision**: Existing single-application Angular structure under `src/app`, following the
master plan §2 folder shape. Feature folders own their routes, services, models, and pages; anything
a second feature would need is promoted to `shared/` or `core/` instead of being duplicated — this
feature is the blueprint, so the split between "feature-local" and "shared" is the durable decision.
`permissions-api.service.ts` lives under `features/roles/` because the role editor is its only
consumer; it moves to `core/` if a second consumer appears.

## Implementation Phases

Ordering is dependency-driven: shared blocks precede the screens that consume them.

**Phase A — Contract corrections and primitives**
`CrudApiService.update()` → `PUT`; add `updateMultipart()` (`POST` + `_method=PUT`). Add the
domain models and `list-query.ts`. Add `export-job.service.ts` with its polling contract.
_Gate: service-level unit tests green before any screen work._

**Phase B — Shared building blocks**
`data-table`, `filter-bar`, `not-found-state`, `entity-select`, `translatable-input`,
`permission-matrix`, `export-button`, `import-dialog`. Ported from Tagus (research R17), behavior
rewritten with signals. Each ships with its own component test.

**Phase C — Roles feature**
`roles-api.service` + `permissions-api.service` (+ tests asserting verbs), then list → form →
detail. Nav group added here, gated so it appears with Roles alone.

**Phase D — Admins feature**
`admins-api.service` (+ tests, including the method-spoofed multipart update), then list → form →
detail, status actions, then export/import.

**Phase E — Cross-cutting**
i18n `en`/`ar` completion, light/dark/RTL/mobile verification with screenshots, accessibility pass
(`aria-current` on nav, focus visibility, labels), `admin-dashboard-frontend-documentation/features/{roles,admins}.md`.

**Verification gates** (Constitution "Development Workflow"): `npm test`, `npm run build`, and
`npm run gen:types:check` must pass before merge. Per project instruction, build and dev-server
commands are not run unless explicitly requested; targeted `ng test --filter` is used during
implementation.

## Complexity Tracking

> No constitution violations. The entries below are accepted trade-offs recorded for review.

| Decision                                                                     | Why needed                                                                                                                       | Simpler alternative rejected because                                                                                                                                                |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modify `CrudApiService.update()` in `core/` rather than override per feature | Base currently POSTs to `{path}/{id}`, which matches no Admin route (405). This feature is the blueprint 58 features clone       | Per-feature overrides would replicate the same correction dozens of times and leave the base class wrong                                                                            |
| Separate `updateMultipart()` instead of implicit `FormData` detection        | Makes the method-spoofed transport visible at the call site                                                                      | Implicit verb switching hides a contract difference that a reader must know about                                                                                                   |
| Idempotency "already in that state" not distinguished in the UI              | The signal exists only in the response `message`, which `ApiClient.unwrap` discards; the resulting state is identical either way | Parsing message strings is brittle and breaks under Arabic. Extending `ApiClient` to expose `message` changes a boundary every caller depends on — recorded as a future improvement |
| Permission catalogue `key` typed `string`, not `PermissionKey`               | A backend permission added before `npm run gen:types` re-runs must still render and stay selectable                              | Narrowing to the generated union would silently drop unknown keys, corrupting a role on save                                                                                        |
| 8 new shared components in one feature                                       | They are the CRUD blueprint; every later feature consumes them                                                                   | Building them inside `features/roles` would force extraction on the very next feature                                                                                               |
