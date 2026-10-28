# Implementation Plan: Tenancy — Tenants

**Branch**: `003-tenancy-tenants` | **Date**: 2026-08-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-tenancy-tenants/spec.md`

## Summary

Deliver the platform-admin Tenants area — list, detail, create, edit, delete, active-state flip, and async
export/import — as a direct clone of the Administration blueprint established in feature 002.

The defining finding of Phase 0 is that **this feature adds no new shared components and no new patterns**. Every
block it needs already exists and already carries its ported Tagus styling, including the
`type-to-confirm-dialog` that decision **D-002** requires for tenant deletion. With Stories 4 and 5 deferred under
**D-001**, the only two components that had no Tagus precedent are out of scope. The work is therefore: one API
service, one permission constant, one route file, four page components, their models, i18n copy, and tests.

Two contract corrections came out of reading the backend source (see [research.md](./research.md)): the tenant list
does **not** return `email`, `phone` or `updated_at` despite its resource advertising them (**R-001**), and the
detail response **does** return `translations` unconditionally, which is what makes a pre-filled edit form possible
(**R-002**). The first amends two requirements; the second confirms one.

## Technical Context

**Language/Version**: TypeScript 5.x, Angular 22.1 — standalone components, zoneless, `bootstrapApplication()`

**Primary Dependencies**: Angular Material (M3 `mat.theme()`), `@ngx-translate/core`, RxJS (HTTP boundary only),
SCSS. No new dependency is introduced by this feature.

**Storage**: None client-side beyond the existing session token, which is touched only via
`core/auth/token.storage.ts`. Filter and paging state lives in the URL query.

**Testing**: Vitest via `@angular/build:unit-test`. Single file: `ng test --filter <pattern>`.

**Target Platform**: Evergreen browsers, desktop and mobile widths, light + dark, LTR + RTL.

**Project Type**: Single-page web application — the Platform Admin client for the `admin-api` guard.

**Performance Goals**: Feature enters the bundle only on navigation (lazy route). Server-side paging, default 10
rows. Export polling at the existing shared interval with a bounded retry budget and teardown on destroy.

**Constraints**: No `HttpClient` in components. No hand-written enum values or permission keys. No `X-Tenant-ID`.
404 and 403 never end the session. Logo preflight at the tenant limit of 15,000 KB — **not** the admin avatar's
5,000 KB.

**Scale/Scope**: 4 routes, 4 page components, 1 API service, ~10 list/detail fields, 3 list filters, 8 permission
keys of which 6 are used. Realistic tenant population is low hundreds.

## Constitution Check

_GATE: evaluated before Phase 0, re-evaluated after Phase 1. Both passes below._

| Principle                                        | Gate                                                                                                                                                                     | Pre-Phase-0                                    | Post-Phase-1                                                                                                                                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **I. Code Quality Is Explicit**                  | Components delegate; API service extends `CrudApiService<T>`; no `any` in exported signatures; no hand-written enums or permission keys; no money arithmetic             | PASS — clone of an existing conforming service | PASS — `TenantsApiService` extends the base; `TENANT_PERMISSIONS` imports `PermissionKey`; type and status render from generated enums (**R-009**); no `DECIMAL` field exists on this resource (**R-010**) |
| **II. Tests Define Expected Behavior**           | Service spec asserts every path and verb against the route file; list and form component specs; failing test first where behaviour is knowable                           | PASS — mirrors 002's test layout               | PASS — see § Testing Strategy. `PUT` on toggle and the `_method` spoof on image-carrying update are both explicitly asserted                                                                               |
| **III. UX Consistency Is A Product Requirement** | Shared design system only; loading/empty/error/permission-denied on every data view; destructive actions confirmed; 422 mapped; 404/403/429 policy; i18n; light/dark/RTL | PASS                                           | PASS — zero new components (**R-004**), so no one-off pattern and no written-rationale exception is needed. Delete uses the existing typed-name dialog                                                     |
| **IV. Performance Budgets Are Enforced**         | Lazy route; server-side paging; no new dependency; declared poll interval and stop condition; explicit teardown                                                          | PASS                                           | PASS — `createCrudRoutes` emits `loadComponent` for all four routes; list is server-paged via `Paginated<T>`; polling reuses `export-job.service` with its existing bounded budget and destroy teardown    |
| **V. Tenant Boundaries Are Non-Negotiable**      | No `X-Tenant-ID`; no multi-guard machinery; cross-tenant filter state in URL                                                                                             | PASS                                           | PASS — `Tenant` has no `tenant_id`; it _is_ the scope (**R-010**). Filters live in the URL query. This feature is the _source_ of the application-wide tenant picker (FR-066), not a consumer of it        |

**Violations requiring justification**: none. Complexity Tracking is therefore omitted.

**Standing obligations carried into `/speckit-tasks`**: `npm test`, `npm run build`, and `npm run gen:types:check`
must pass before merge. UI changes need a visual verification note covering light, dark and RTL.

## Spec Amendments

Phase 0 verification invalidated two requirements. Both are amended here rather than silently dropped; the spec
file has been updated to match.

| ID         | Was                                                                                                     | Now                                                                                                                        | Source                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **FR-012** | List presents logo/initials, name, code, type, **phone, email**, active state, user count, created date | List presents logo/initials, name, code, type, active state, user count, created date. Phone and email are **detail-only** | **R-001** — `indexSelected()` never selects those columns, so they serialize as `null` on every row |
| **FR-014** | Phone numbers render left-to-right on **list and detail**                                               | Phone numbers render left-to-right **on detail**, where they are the only place a phone is shown                           | **R-001**                                                                                           |

**FR-025** is unchanged but is now _resolved_ rather than open: **OPEN-3** is closed by **R-003**.

**Story 2, scenario 6** ("every field is pre-filled on edit") is confirmed achievable by **R-002**.

## Project Structure

### Documentation (this feature)

```text
specs/003-tenancy-tenants/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── tenants-api.md   # Phase 1 output
├── checklists/
│   └── requirements.md  # From /speckit-specify
└── tasks.md             # Phase 2 — NOT created by /speckit-plan
```

### Source Code (repository root)

```text
src/app/features/tenants/
├── tenants.permissions.ts              # 6 used keys; act-as and cross-tenant deliberately absent (FR-067)
├── tenants.routes.ts                   # createCrudRoutes({ namespace: 'tenants', … })
├── models/
│   ├── tenant-filters.model.ts         # TenantListQuery + FilterSpec (search, type, isActive)
│   └── tenant-payload.model.ts         # TenantCreatePayload | TenantUpdatePayload
├── pages/
│   ├── tenant-list/
│   │   ├── tenant-list.component.ts
│   │   └── tenant-list-view.ts         # column + row-action projection, mirrors admin-list-view
│   ├── tenant-detail/
│   │   └── tenant-detail.component.ts
│   └── tenant-form/
│       ├── tenant-form.component.ts
│       └── tenant-form-payload.ts      # form model → create/update payload, drops `code` on edit
└── services/
    └── tenants-api.service.ts

src/app/domain/models/
└── tenant.model.ts                     # Tenant, TenantListItem, TenantTranslation

public/i18n/{en,ar}.json                # `tenants` subtree added
```

**Structure Decision**: The canonical feature-folder shape from `admin-dashboard-frontend-documentation/frontend-implementation-plan.md` §2,
identical to `src/app/features/admins/`. `domain/models/tenant.model.ts` sits beside `admin.model.ts` and
`role.model.ts` because the tenant shape is consumed outside this feature — the application-wide tenant picker
(FR-066) needs it. Feature-local models (filters, payloads, form projections) stay under the feature.

**No new files under `src/app/shared/`.** That is the plan's central claim; see **R-004**.

## Design Fidelity Approach (FR-056–FR-058)

The template at `/tagus` is the only visual source, but this feature does not read from it directly. Every block
it uses was ported during Phases 2–4 and already carries its Tagus SCSS:

| Screen             | Composition                                                                                   | Tagus lineage                                                          |
| ------------------ | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Tenant list        | `filter-bar` + `data-table` + `status-chip` + `user-info` + `export-button` + `import-dialog` | `tagus/src/app/tables/data-table`, `ui-kit/chips`, `ui-kit/pagination` |
| Tenant detail      | `entity-card` + `status-chip` + `action-button` + `not-found-state`                           | `tagus/src/app/pages/profile`, `ui-kit/cards`                          |
| Tenant form        | `translatable-input` + `avatar-field` + Material selects in `.tagus-form-group` chrome        | `tagus/src/app/forms/advanced-form`, `ui-kit/form-field`               |
| Delete confirm     | `type-to-confirm-dialog`                                                                      | `tagus` `.create-dialog-box` chrome (already ported)                   |
| State-flip confirm | `confirm-dialog`                                                                              | same                                                                   |

Verification is therefore a **regression** check — that the cloned screens still render correctly in light, dark
and RTL at both widths — rather than a new-design review. Recorded as a task, not waived.

## Key Implementation Decisions

1. **`TenantsApiService extends CrudApiService<Tenant, number, TenantListItem>`**, constructed with
   `super(api, 'tenants', { toggleActiveVerb: 'PUT', importFileValidator: validateTenantImportFile })`. The
   default `toggleActivePath` of `toggle-is-active` is correct (**R-005**).

2. **`update()` branches on the presence of a `File`**, exactly as `AdminsApiService.update()` does: with an
   image it calls `updateMultipart()` (which sets `_method: 'PUT'` and POSTs); without one it calls `api.put()`
   (**R-003**).

3. **`code` is stripped in `toUpdateRequestPayload()`**, not merely hidden in the template, so a stale form model
   can never submit it (FR-021).

4. **`startExport()` is overridden to carry the list filters**, mirroring `AdminsApiService.startExport()`.

5. **A new `validateTenantImportFile`** goes in `shared/validators/` alongside the admin one — the import limit
   (10,240 KB) matches Admins, but the **logo** limit (15,000 KB) does not match the admin avatar's 5,000 KB, so
   the form must not reuse the avatar validator's max (FR-024). This is the single highest-risk copy-paste error
   in the feature and gets its own test.

6. **No sort is wired.** `readListQuery` parses `sortBy`/`sortDirection` generically, but no column is marked
   sortable and the tenant query record omits both params (FR-013, **A-001**).

7. **`per_page` is snake_case; the three filters are camelCase** (`search`, `type`, `isActive`) — matching
   `TenantFilter`'s whitelisted methods exactly.

## Testing Strategy

Per Principle II, at the lowest layer that proves each behaviour.

**`tenants-api.service.spec.ts`** — every path and verb against `Modules/Tenant/routes/admin-api.php`:
`toggle-is-active` is `PUT` (not `PATCH`, not `POST`); an image-carrying update POSTs with `_method=PUT` rather
than PUT-ing; `code` is absent from the update body even when present on the input; `isActive` serializes as
`1`/`0`; export carries the current filters; a zero-match export `400` starts no polling; job status parses from
the enum _name_ string.

**`tenant-list.component.spec.ts`** — loading, empty, filtered-empty, error-with-retry, out-of-range-page
recovery; the three filters round-trip through the URL with a page reset; every mutating control is gated;
`users_count` renders but is not sortable; **no email or phone column is rendered** (**R-001** regression guard).

**`tenant-form.component.spec.ts`** — per-locale name validation; `code` present on create and absent on edit;
logo preflight rejects at 15,360,000 bytes and accepts below it (guarding decision 5); 422 maps onto `phone`,
`email`, `type` and `{locale}.name`; unsaved-changes reporting.

**`tenant-detail.component.spec.ts`** — renders phone and email from the detail payload; renders **no**
trading-hours or owners section (FR-036 regression guard); 404 renders not-found without signing out.

**Delete confirmation** — covered in the list and detail specs: the confirm action is not dispatched until the
typed value matches the tenant name exactly (FR-030, **D-002**).

**Accepted gaps**: none. If any emerges during `/speckit-tasks`, it must be recorded there with reason, risk,
owner and follow-up date.

## Phase 1 Artifacts

- [data-model.md](./data-model.md) — entities, field-by-field nullability, validation rules, state transitions
- [contracts/tenants-api.md](./contracts/tenants-api.md) — the 10 in-scope endpoints with verbs, payloads and status codes
- [quickstart.md](./quickstart.md) — runnable validation scenarios

## Open Items Carried Forward

| ID                                                                                              | Status                                        | Owner   |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------- | ------- |
| **OPEN-3** — update submission carrying a logo                                                  | **Closed** by **R-003**                       | —       |
| **OPEN-4** — trading-hours range validation                                                     | Dormant; reopens with **D-001**               | Backend |
| **OPEN-5** _(new)_ — list omits `email`/`phone`/`updated_at` while the resource advertises them | Open, non-blocking; **R-001** ships around it | Backend |
| **D-001** — trading-hours and owners read path                                                  | Deferred feature work; follow-up filed        | Backend |
| **D-002** — no dependent-record check on tenant delete                                          | Mitigated client-side; follow-up filed        | Backend |
