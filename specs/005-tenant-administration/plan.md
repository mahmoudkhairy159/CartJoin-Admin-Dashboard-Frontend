# Implementation Plan: Tenant Administration — Roles & Tenant Admins

**Branch**: `005-tenant-administration` | **Date**: 2026-08-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-tenant-administration/spec.md`

## Summary

Deliver tenant-side staff administration: tenant roles with their permission catalogue, and tenant
administrators with their lifecycle actions, both as cross-tenant screens, plus an Admins tab on the tenant
detail screen.

This feature **adds no new shared components** — the property feature 004 paid for. Its two filter needs are
served by the `filter-bar` entity variant 004 introduces, its tab slots into the shell 004 builds, and its
administrator service _extends_ the read-only slice 004 creates. That makes feature 004 a hard prerequisite.

Two Phase 0 findings changed the design, and one changes other features:

1. **Neither cross-tenant list can name its owning tenant**, for two different reasons, so **FR-008 and FR-021
   are satisfied by two different mechanisms** (**R-203**) — a session-cached lookup for administrators, and a
   required tenant selection for roles.
2. **Sorting is supported after all** (**R-201**). Three specs, including two already written, say it is not.
   Amended here; raised as **OPEN-15** for 003 and 004 rather than changed under this spec.
3. **Tenant permission keys are a separate catalogue from the generated union** and must never be typed as
   `PermissionKey` (**R-202**) — a live type-safety trap, since `banners.show` exists in both namespaces
   meaning different things.

## Spec Amendments

Phase 0 verification invalidated one assumption and sharpened one constraint.

| ID         | Was                                                                           | Now                                                                                                                                                                                                                                   | Source    |
| ---------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **A-001**  | "Neither list accepts a sort instruction; ordering is fixed by the platform." | Both lists accept `sortBy` + `sortDirection`, restricted to `id`, `created_at`, `updated_at`, direction defaulting to `desc`. Name, email and role are **not** sortable                                                               | **R-201** |
| **C-007**  | The role list representation omits its owning tenant                          | The role **list and detail** representations both omit it, and roles carry no `tenant_id` either — the owning tenant is unknowable from any tenant-role response, despite the controller eager-loading the relation and discarding it | **R-203** |
| **FR-008** | Every role row displays its owning tenant, resolved without a per-row request | The roles list requires a tenant selection and names that tenant in the screen header; every row provably belongs to it                                                                                                               | **R-203** |

## Technical Context

**Language/Version**: TypeScript 5.x, Angular 22.1 — standalone components, zoneless

**Primary Dependencies**: Angular Material, `@ngx-translate/core`, RxJS at the HTTP boundary, SCSS. **No new
dependency and no new shared component.**

**Storage**: None client-side beyond the session token. Filter, sort and paging state live in the URL query. The
tenant lookup and the tenant permission catalogue are cached per session as reference data.

**Testing**: Vitest via `@angular/build:unit-test`. Single file: `ng test --filter <pattern>`.

**Target Platform**: Evergreen browsers, desktop and mobile, light + dark, LTR + RTL.

**Performance Goals**: All routes lazy. Server-side paging, default 10 rows. The Admins tab defers its fetch
until selected. The tenant lookup is one cached request for the whole session, never one per row.

**Constraints**: No `HttpClient` in components. No `X-Tenant-ID`. 403/404 never end the session. Tenant
permission keys are opaque strings, never `PermissionKey`. Administrator uniqueness is per-tenant and must not
be reproduced client-side.

**Scale/Scope**: 8 routes, 8 page/tab components, 2 API services (one extended, one new) plus a catalogue
service, 6 admin filters, 2 role filters, 10 permission keys.

## Constitution Check

_GATE: evaluated before Phase 0 and re-evaluated after Phase 1._

| Principle                                        | Gate                                                                                                                      | Pre-Phase-0                                             | Post-Phase-1                                                                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **I. Code Quality Is Explicit**                  | Components delegate; services extend `CrudApiService<T>`; no `any`; generated keys and enums; no money arithmetic         | PASS                                                    | PASS — both services extend the base; tenant permission keys are a deliberate opaque alias, justified in **R-202**, not an `any` escape; no `DECIMAL` field exists (**R-209**) |
| **II. Tests Define Expected Behavior**           | Service specs assert paths and verbs; list and form component specs; failing test first                                   | PASS                                                    | PASS — see § Testing Strategy. The tenant→role correlation and the two owning-tenant mechanisms each get dedicated coverage                                                    |
| **III. UX Consistency Is A Product Requirement** | Shared design system; five states; destructive actions confirmed; 422 mapped; i18n; light/dark/RTL                        | PASS                                                    | PASS — **zero new shared components** (**R-208**); the permission matrix, avatar field and password field are reused as built                                                  |
| **IV. Performance Budgets Are Enforced**         | Lazy routes; server-side paging; no new dependency; teardown                                                              | PASS                                                    | PASS — all routes lazy; the Admins tab defers its fetch; the tenant lookup is one cached request, satisfying **SC-011**'s no-per-row-request rule directly                     |
| **V. Tenant Boundaries Are Non-Negotiable**      | No `X-Tenant-ID`; **every cross-tenant list shows its owning tenant**; scope from a typed source; filter state in the URL | ⚠️ **At risk** — roles carry no tenant reference at all | PASS **with a recorded deviation in mechanism** — see below                                                                                                                    |

### Principle V deviation — roles list scope

**The rule**: "Every cross-tenant list MUST display the owning tenant so a record's scope is never ambiguous."

**The problem**: a tenant role carries no `tenant` object and no `tenant_id`, on either its list or its detail
representation (**R-203**). There is no column to render and nothing to look one up by. The obligation cannot be
met by the means the rule names.

**The resolution**: the roles list requires a tenant to be selected before it renders any rows, and names that
tenant prominently in the screen header. Every row provably belongs to the tenant the operator chose.

**Why this satisfies the principle**: the rule's stated purpose is that "a record's scope is never ambiguous",
and its rationale calls scope ambiguity "the highest-impact defect class" on this surface. A list scoped to one
explicitly chosen tenant is _less_ ambiguous than a column, not more — there is no per-row value to misread.
This is a deviation in mechanism with a stronger outcome, not a weakening.

**Why not the alternatives**: showing `tenant_id` is impossible (roles do not carry it); resolving per row is
impossible for the same reason and forbidden by **SC-011**; dropping the obligation would leave genuinely
ambiguous scope. Blocking on the backend was rejected because the chosen design is good on its own terms.

**Tracking**: **OPEN-11** stays open for the one-line backend fix — the controller already eager-loads the
tenant relation and the resource discards it. If it lands, the required-selection constraint can be relaxed to
an optional filter plus a column.

**Violations requiring justification**: one, resolved above with a stronger outcome than the literal rule.
Recorded here rather than in Complexity Tracking, which stays empty.

**Standing obligations for `/speckit-tasks`**: `npm test`, `npm run build`, `npm run gen:types:check` before
merge; a visual verification note covering light, dark and RTL.

## Project Structure

```text
src/app/features/tenant-roles/
├── tenant-roles.permissions.ts
├── tenant-roles.routes.ts
├── models/
│   ├── tenant-role-filters.model.ts     # search, tenantId (required)
│   └── tenant-role-payload.model.ts     # create carries tenant_id; update does not
├── pages/
│   ├── tenant-role-list/
│   ├── tenant-role-detail/
│   └── tenant-role-form/
└── services/
    ├── tenant-roles-api.service.ts
    └── tenant-permissions-api.service.ts   # clone of features/roles/services/permissions-api.service.ts

src/app/features/tenant-admins/           # EXTENDED, not created — feature 004 made the read-only slice
├── tenant-admins.permissions.ts
├── tenant-admins.routes.ts
├── models/
│   ├── tenant-admin-filters.model.ts
│   └── tenant-admin-payload.model.ts
├── pages/
│   ├── tenant-admin-list/
│   ├── tenant-admin-detail/
│   └── tenant-admin-form/
└── services/
    └── tenant-admins-api.service.ts      # listByTenant() already exists — ADD to it (OPEN-13)

src/app/features/tenants/pages/tenant-detail/
└── tabs/tenant-admins-tab/               # slots into the tab shell feature 004 builds

src/app/shared/utils/
└── tenant-lookup.ts                      # session-cached id → {name, image_url} (R-203)

src/app/domain/models/
├── tenant-role.model.ts
└── tenant-admin.model.ts                 # EXTENDED from feature 004's minimal TenantAdminOption

public/i18n/{en,ar}.json                  # tenantRoles, tenantAdmins subtrees
```

**Structure Decision**: Two feature folders, because tenant roles and tenant administrators are separate
resources with separate routes and permissions — mirroring how features 002 keeps `roles/` and `admins/` apart.
`tenant-lookup.ts` goes in `shared/utils/` rather than either feature because both need it and later
cross-tenant features will too.

**No new files under `src/app/shared/components/`.**

## Key Implementation Decisions

1. **`TenantRolesApiService extends CrudApiService<TenantRole, number>`** with `super(api, 'tenant-roles')`. No
   export methods — the platform provides none for roles (FR-018).

2. **`TenantAdminsApiService` is extended, not recreated.** Feature 004 created it with `listByTenant()` only
   (**OPEN-13**). This feature makes it extend `CrudApiService<TenantAdmin, number, TenantAdminListItem>` and
   adds the rest. A task explicitly verifies no second service was created.

3. **No export or import methods on the administrator service** (**D-004**, FR-018a). The platform has the
   dispatch routes but none of the retrieval routes, so the capability is withheld entirely.

4. **`tenant_id` is stripped in `toRoleUpdatePayload()`** — required on create, absent from the update rules
   (**C-006**, FR-011) — in the mapper, not the template.

5. **`permission_type` converts on the boundary**: `'all' | 'custom'` on write, integer `1 | 2` on read
   (**C-005**). One mapper each way in the service, never in a component.

6. **`TenantPermissionKey = string`**, declared in `features/tenant-roles/models/` with a comment pointing at
   **R-202**. It must never be imported from, or assignable to, `@core/authorization/permission-keys`.

7. **`tenant-lookup.ts` caches the tenant dropdown for the session** and exposes `nameFor(id)` and
   `imageFor(id)`. The administrator list binds its owning-tenant cell to it. One request, never per row.

8. **The roles list requires a tenant**: until one is selected the screen renders a "choose a tenant" prompt
   rather than an empty table, and the selection lives in the URL so the view is shareable (**R-203**).

9. **The administrator form's role picker is scoped to the selected tenant**, sourced from the _paginated_
   roles list filtered by tenant — the unpaginated one accepts no tenant filter (**C-002**, **R-207**).
   Changing the tenant clears the role.

10. **Sorting is wired on both lists**, restricted to `id`, `created_at`, `updated_at`, direction defaulting to
    `desc` (**R-201**). No other column header is rendered sortable.

11. **Deactivate is gated on the delete permission, restore on the edit permission** — matching the platform
    exactly, however unintuitive (**C-008**, FR-003). A comment at the call site records why.

## Testing Strategy

**`tenant-roles-api.service.spec.ts`** — paths and verbs against
[contracts/tenant-administration-api.md](./contracts/tenant-administration-api.md); `tenant_id` present on
create and **absent** on update; `permission_type` sent as `'all'`/`'custom'` and parsed from `1`/`2`;
`tenantId` and `search` serialize correctly; `sortBy` restricted to the three allowed columns; **no export
method exists**.

**`tenant-admins-api.service.spec.ts`** — the full CRUD surface plus `deactivate` and `restoreAccount` paths;
`listByTenant` still addresses `tenant-admins/tenant/{tenantId}` (feature 004's assertion must keep passing);
an image-bearing create/update submits as a file upload; **no export or import method exists** (**D-004**
guard); all six filters serialize.

**`tenant-role-list.component.spec.ts`** — the five states; **no rows render until a tenant is selected**, and
the chosen tenant is named in the header (**R-203** guard); the tenant selection round-trips through the URL;
sorting limited to the three allowed columns.

**`tenant-role-form.component.spec.ts`** — tenant selector required on create, absent on edit; "grant
everything" hides the picker and submits no selection; "custom" requires one; a duplicate-name 422 maps onto the
right locale field; permission keys are passed through untouched.

**`tenant-admin-list.component.spec.ts`** — the five states; **every row renders its owning tenant name**
resolved from the cached lookup, with **exactly one lookup request regardless of row count** (**SC-011** guard);
all six filters round-trip with a page reset; the role filter's options scope to the filtered tenant;
**no phone, username, sign-in-history or timestamp column** (**C-001** guard); **no export or import control**
(**D-004** guard).

**`tenant-admin-form.component.spec.ts`** — the role selector is unavailable until a tenant is chosen; it offers
only that tenant's roles; **changing the tenant clears the role** (**SC-002** guard); password required on
create and optional on edit; birth date must be before today; avatar preflight at the tenant-admin limit;
address street required once any address field is filled; per-tenant uniqueness 422s map onto their fields and
are **not** reproduced client-side.

**`tenant-admin-detail.component.spec.ts`** — the full record renders including phone, username, address and
sign-in history; deactivate is gated on delete and restore on edit (**C-008** guard); restore is offered only
for a self-deleted account.

**`tenant-admins-tab.component.spec.ts`** — only the viewed tenant's administrators; no owning-tenant column; no
fetch until the tab is selected; the add action pre-scopes both tenant and role.

**`tenant-lookup.spec.ts`** — one request per session; unknown ids degrade to a placeholder rather than throwing.

**Accepted gaps**: none.

## Phase 1 Artifacts

- [data-model.md](./data-model.md)
- [contracts/tenant-administration-api.md](./contracts/tenant-administration-api.md)
- [quickstart.md](./quickstart.md)

## Dependencies

**Feature 004 must land first.** Three prerequisites come from it (**R-208**): the `filter-bar` entity variant,
the tenant-detail tab shell, and the `TenantAdminsApiService` read-only slice. Starting this feature before 004
means building all three here — which would duplicate them when 004 lands.

## Open Items Carried Forward

| ID                                                                                             | Status                                                                   | Owner     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------- |
| **OPEN-9** — admin list omits phone, username, sign-in history, timestamps                     | Open, non-blocking; FR-023 ships around it                               | Backend   |
| **OPEN-10** — role names unique globally rather than per tenant                                | Open; refusal surfaced as-is                                             | Backend   |
| **OPEN-11** — roles carry no owning tenant at all                                              | Open; mechanism decided (**R-203**), one-line backend fix would relax it | Backend   |
| **OPEN-12** — admin export/import have no retrieval routes                                     | Open; US7 deferred (**D-004**)                                           | Backend   |
| **OPEN-13** — extend, do not replace, `TenantAdminsApiService`                                 | Open; verified by a task here                                            | This repo |
| **OPEN-15** _(new)_ — sorting is supported but suppressed in 003 and forbidden by 004's FR-014 | Open; **not** changed under this spec                                    | This repo |
| **OPEN-16** _(new)_ — tenant permission keys typed as opaque strings                           | Open; revisit if a feature needs to reason about them                    | This repo |
