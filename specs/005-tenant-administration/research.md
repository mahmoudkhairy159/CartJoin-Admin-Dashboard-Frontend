# Phase 0 Research: Tenant Administration — Roles & Tenant Admins

**Feature**: [spec.md](./spec.md) · **Date**: 2026-08-21

Verified against `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/TenantAdmin/`,
`Modules/BaseModule/App/Http/Controllers/BaseController.php` and the shipped frontend under `src/app/`.

The spec's ten contract constraints (**C-001**–**C-010**) were established during `/speckit-specify` and are not
re-derived here. Two of them (**C-001**, **C-007**) turned out to be worse than recorded — see **R-203**.

---

## R-201 — Sorting _is_ supported, and three specs say it is not

**Decision**: Wire server-side sorting on both list screens, limited to the columns the platform whitelists.
Amend **A-001** in this spec. Raise the same correction against features 003 and 004 as follow-up work.

**Evidence**: `BaseController::handleIndex()` currently reads:

```php
$data = $this->getService()->getAll(
    filters: $this->indexFilters($request),
    with: $this->indexWith(),
    selected: $this->indexSelected(),
    sortBy: $this->indexSortBy($request),          // ← present
    sortDirection: $this->indexSortDirection($request),
    withCount: $this->indexWithCount(),
    perPage: (int) $request->get('per_page', 10),
);
```

`indexSortBy()` accepts `sortBy` **or** `sort_by`, in camelCase or snake_case, normalizes to snake_case, and
validates against `indexSortableColumns()`. `indexSortDirection()` accepts `sortDirection`/`sort_direction`
and defaults to **`desc`**. An unrecognized column falls back to the default rather than erroring.

`indexSortableColumns()` defaults to `['id', 'created_at', 'updated_at']`. **No controller in either the Tenant
or TenantAdmin module overrides it**, so exactly those three are sortable everywhere in scope. All four relevant
controllers — `TenantController`, `TenantBranchController`, `TenantAdminController`, `TenantRoleController` —
delegate to `handleIndex()`, so all four support sorting.

**Why three specs got this wrong**: when feature 003 was planned, the `handleIndex()` body passed no sort
arguments — that was read directly and recorded as **A-001**. The backend has changed since. This is a live
repository, not a frozen contract, and the assumption was correct when written and is wrong now.

**Impact**:

| Feature        | Status                                                                                          | Action                                           |
| -------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **005** (this) | A-001 amended; sorting wired on both lists                                                      | In scope                                         |
| **004**        | FR-014 says "no column may be presented as sortable" — now wrong                                | Follow-up **OPEN-15**; not silently changed here |
| **003**        | Shipped; `TenantsApiService.toTenantQueryRecord()` deliberately strips `sortBy`/`sortDirection` | Follow-up **OPEN-15**                            |

**Rationale**: Sorting by creation date is genuinely useful on a staff list ("who was added most recently"), and
the capability costs almost nothing — `readListQuery` already parses `sortBy`/`sortDirection`, and
`toListQueryParams` already serializes them. Feature 003's service had to add code to _suppress_ them.

**Alternatives considered**:

- _Ignore it and keep A-001 for consistency across the tenancy features._ Rejected — consistency with a
  documented falsehood is not a virtue, and the next feature would inherit it too.
- _Retrofit 003 and 004 as part of this feature._ Rejected — both are out of this feature's scope; changing a
  shipped feature's behaviour under an unrelated spec is exactly the scope creep the constitution's workflow
  section guards against. Raised as **OPEN-15** instead.

**Constraint**: only `id`, `created_at` and `updated_at` are sortable. Name, email and role are **not**, so
those column headers must not appear sortable. Direction defaults to `desc`.

---

## R-202 — Tenant permission keys are a different catalogue from the generated union

**Decision**: Type tenant permission keys as an opaque `TenantPermissionKey = string` alias — **never** as the
generated `PermissionKey`. Treat the catalogue as runtime data, cached per session.

**Evidence**: `scripts/generate-backend-types.mjs` states its scope explicitly:

```
Only the admin-surface ACL (`acl.php`) is read. `tenant_acl.php` and
`vendor_acl.php` belong to guards this dashboard does not target.
```

`src/app/core/authorization/permission-keys.ts` therefore contains the 223 **platform** keys and exports exactly
three symbols: `PermissionKey`, `PERMISSION_KEYS`, `isPermissionKey`.

Meanwhile `TenantPermissionRepository::getAllPermissions()` returns `core()->getTenantACL()`, which aggregates
**42 `tenant_acl.php` files** — a completely separate catalogue describing what a _tenant's staff_ may do inside
their storefront.

**This is a live type-safety trap.** The two catalogues overlap in shape and sometimes in spelling: `banners.show`
exists in both, meaning one thing to the platform admin and another to tenant staff. If tenant permission keys
were typed as `PermissionKey`, TypeScript would happily accept a platform key where a tenant key belongs and
the compiler would never object.

**Rationale**: CLAUDE.md rule 7 ("never hand-write a permission key; import from the generated union") applies to
**platform** keys. Tenant keys are not generated and cannot be — they belong to a guard this dashboard does not
authenticate against. They are data this application displays and round-trips, never data it checks against the
current operator. Rule 8 ("never parse a permission key") still applies: they stay opaque.

**Consequence for FR-014**: the catalogue's `name` values are **translation keys**
(`tenantadmin::app.admin.tenant_roles.show`), not readable copy — the same shape the platform catalogue returns.
`PermissionsApiService` already handles exactly this, falling back through `name`/`label`. See **R-205**.

**Alternatives considered**:

- _Extend the generator to emit a `TenantPermissionKey` union too._ Rejected for this feature — it would add a
  second generated artifact, a second drift gate, and a compile-time coupling to a guard we do not serve, to
  buy type safety over values we only ever pass through. Worth revisiting if a later feature needs to _reason_
  about tenant keys rather than display them. Recorded as **OPEN-16**.

---

## R-203 — Neither cross-tenant list can name its owning tenant, for two different reasons

**Decision**: Two different resolutions, because the two resources fail differently.

- **Tenant Admins** — resolve `tenant_id` → tenant name through a **session-cached tenant lookup**, built once
  from the tenant dropdown. One request per session, not per row.
- **Tenant Roles** — require a tenant to be selected before the list renders. Scope becomes unambiguous by
  construction rather than by a column.

**Evidence**:

`BaseController` defaults `indexWith()` and `showWith()` to `['tenant']`. But:

| Resource      | Eager-loads tenant?                                                                   | Emits tenant name?                                                                               | Emits `tenant_id`?                                                 |
| ------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Tenant Admins | **No** — `indexWith()` overridden to `['role']`, `showWith()` to `['role','address']` | No                                                                                               | **Yes** — in `indexSelected()`, and `TenantAdminResource` emits it |
| Tenant Roles  | **Yes** — no override, so the default `['tenant']` applies                            | **No** — `BaseTenantRoleResource` and `TenantRoleResource` emit neither `tenant` nor `tenant_id` | **No**                                                             |

The roles case is the sharper one: the controller loads the tenant relation on every query and the resource
then discards it. The data crosses the database boundary and is thrown away before serialization. A one-line
backend fix, and completely unavailable to the client until it lands.

This makes **C-007** worse than the spec recorded: it is not merely that the _list_ representation omits the
tenant — **the detail representation omits it too**, so there is no second request that could recover it. There
is no client-side derivation. A role's owning tenant is genuinely unknowable from any tenant-role response.

**Why the two resolutions differ**:

_Tenant Admins_ have `tenant_id`, so the only missing piece is a name for a number. The tenant dropdown is
already session-cacheable reference data under the project's caching rule, and feature 003 already ships the
dropdown source. A `TenantLookup` keyed by id gives every row its tenant name and logo from one cached response.
This satisfies **SC-011**'s prohibition on per-row requests directly.

_Tenant Roles_ have nothing to look up. The only way to make scope unambiguous is to make the operator state it:
the roles list requires a tenant selection, shows that tenant prominently in the screen header, and lists only
its roles. `TenantRoleFilter` implements `tenantId()`, so the filter genuinely works — verified, not assumed
(this is exactly what feature 004's **B-004** caught elsewhere).

**Rationale**: Principle V's obligation is that "a record's scope is never ambiguous", and it names an
owning-tenant column as the means. A list scoped to exactly one operator-chosen tenant, with that tenant named in
the header, satisfies the obligation's intent more strongly than a column — every row provably belongs to the
tenant the operator picked. This is a deviation in mechanism, not in outcome, and it is recorded in the
Constitution Check rather than waved through.

**Alternatives considered**:

- _Show the raw `tenant_id` number on role rows._ Impossible — roles do not even carry it.
- _Fetch each role's tenant separately._ Impossible for the same reason, and forbidden by **SC-011** anyway.
- _Drop FR-008._ Rejected — it would leave a cross-tenant list with genuinely ambiguous scope, which is the
  highest-impact defect class this surface has.
- _Block the feature until the backend adds the field._ Rejected — the required-tenant-selection design is
  good on its own terms, and arguably better for an operator who is nearly always working within one tenant.

Recorded as **OPEN-11** (already open) with the mechanism now decided.

---

## R-204 — Every tenant-admin filter is genuinely implemented

**Decision**: Ship all six filters named in FR-019 with confidence.

**Evidence**: `TenantAdminFilter` declares `search()`, `tenantId()`, `roleId()`, `blocked()`, `isActive()` and
`deletedByUser()` — one method for every key `TenantAdminController::indexFilters()` accepts.
`TenantRoleFilter` declares `search()` and `tenantId()`, matching what the roles list needs.

**Rationale**: Worth verifying explicitly rather than assuming, because the sibling resource in feature 004
accepts three filter keys it implements nowhere (**B-004**), which cost that feature three controls and a shared
component. Tenant administration has no such gap.

---

## R-205 — The permission catalogue and matrix are fully reusable

**Decision**: Reuse `shared/components/permission-matrix` unchanged, and clone
`features/roles/services/permissions-api.service.ts` as a tenant-catalogue variant.

**Evidence**: The tenant catalogue's response shape is identical to the platform's — groups carrying `name` and
`sort`, each with `permissions[]` of `{ key, name }`. The existing `PermissionsApiService` spec shows it already
tolerates `name` **or** `label` and sorts groups by `sort`, and `permission-matrix` already consumes
`PermissionGroupView[]` with group-level select-all, indeterminate state and accessible per-group labels.

**Rationale**: The role editor is the largest single component in this feature, and it already exists. Only the
endpoint and the key type differ (**R-202**).

**Consequence**: the catalogue is authentication-gated only (**C-009**), so the picker works even for an operator
who cannot view the roles list — matching Story 6's scenario 3.

---

## R-206 — The administrator list is thin but the detail is complete

**Decision**: Render the reduced column set on the list (FR-023) and the full record on detail (FR-024).

**Evidence**: `TenantAdminController::indexSelected()` returns
`['id','tenant_id','birth_date','role_id','name','email','image','is_active','blocked']`, while
`TenantAdminResource` emits `username`, `phone`, `email_verified_at`, `phone_verified_at`, `deleted_by_user_at`,
`last_login_at`, `last_failed_login_at`, `login_attempts`, `created_at` and `updated_at` as well — all `null` on
the list. The controller declares **no** `showSelected()` override, so `BaseController`'s default `[]` applies
and the detail loads the full row.

This is the same class of defect as feature 003's **R-001** and feature 004's **B-001**, but milder: unlike
branches, the tenant-admin detail _is_ richer than its list row, so nothing is permanently unviewable.

---

## R-207 — Correlated tenant and role selection

**Decision**: The administrator form's role picker is a remote entity filter sourced from the **paginated**
roles list filtered by the selected tenant. Changing the tenant clears the role.

**Evidence**: Both `StoreTenantAdminRequest` and `UpdateTenantAdminRequest` validate
`role_id` with `Rule::exists('tenant_roles','id')->where('tenant_id', $tenantId)`, correlated to the submitted
tenant. `TenantRoleController::getAllWithoutPagination()` accepts only `['search']` — no tenant filter — so the
unpaginated listing cannot scope the picker (**C-002**). The paginated `index` does accept `tenantId`
(**R-204**), so that is the source.

**Rationale**: Submitting a foreign tenant's role produces a 422 the operator cannot act on, because the offending
option should never have been offered.

---

## R-208 — Reuse of feature 004's groundwork

**Decision**: This feature adds **no new shared components**. Everything it needs was either already shipped or
is being added by feature 004.

**Evidence**:

| Need                                                            | Source                                                                                  |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Remote entity filter (tenant, role)                             | `filter-bar` `{ kind: 'entity' }` — added by feature 004 (**R-101**)                    |
| Tab shell on tenant detail                                      | Added by feature 004 (**R-102**); this feature appends an Admins tab                    |
| `TenantAdminsApiService`                                        | Created read-only by feature 004 (**R-103**); this feature **extends** it (**OPEN-13**) |
| Permission picker                                               | `permission-matrix`, feature 002                                                        |
| Avatar, password, status chips, confirm dialogs, list machinery | Features 002–003                                                                        |

**Consequence — a hard ordering dependency**: feature 004 must land before this one, or three of its
prerequisites do not exist. This is stated in the plan's dependency section rather than left implicit.

**Rationale**: This is the payoff for feature 004 having absorbed the cost of the shared additions. Recording it
here also makes **OPEN-13** actionable: a task in this feature verifies the service was extended, not replaced.

---

## R-209 — Money, headers and self-modification

**Decision**: No special handling; recorded to satisfy the constitution's requirement that every plan address
each principle explicitly.

**Evidence**: No tenant-role or tenant-admin field is a `DECIMAL`, so Principle I's string-money rule does not
apply. No `X-Tenant-ID` header is sent; the owning tenant travels as a `tenant_id` field and `tenantId` filter,
legitimate on this surface. A platform operator is never one of these tenant administrators, so the self-edit
refusals that constrain the platform Admins feature have no equivalent (**A-007**).

---

## Open items after Phase 0

- **OPEN-9**, **OPEN-10**, **OPEN-11**, **OPEN-12** — carried from the spec. **OPEN-11**'s mechanism is now
  decided (**R-203**); the backend fix remains desirable.
- **OPEN-13** — carried from feature 004: extend, do not replace, `TenantAdminsApiService`.
- **OPEN-15** _(new)_ — Sorting is supported by the platform but suppressed in feature 003's shipped service and
  forbidden by feature 004's FR-014 (**R-201**). Both should be revisited so the tenancy features behave
  consistently. Not changed under this spec.
- **OPEN-16** _(new)_ — Tenant permission keys are typed as opaque strings (**R-202**). If a later feature needs
  to reason about them rather than display them, consider extending the generator to emit a
  `TenantPermissionKey` union from the 42 `tenant_acl.php` files.
