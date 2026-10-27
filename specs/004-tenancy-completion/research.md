# Phase 0 Research: Tenancy — Branches, Trading Hours & Owners

**Feature**: [spec.md](./spec.md) · **Date**: 2026-08-21

Verified against backend source under `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Tenant/` and the
shipped frontend under `src/app/`. Nothing inferred from prose documentation.

The original spec's B-003 conclusion was corrected on 2026-08-22: `required|array` does not imply
`min:1`, so an empty owner set is valid. D-003 was also amended after tenant show began eager-loading
`workingHours.slots` and `owners`.

---

## R-101 — This feature _does_ add shared components, unlike feature 003

**Decision**: Accept three additions to `src/app/shared/`, each composed from Tagus primitives. Record the
departure from feature 003's zero-new-components property explicitly rather than letting it pass unnoticed.

**Evidence**: `src/app/shared/components/filter-bar/filter-bar.component.ts` models a filter as:

```ts
export type FilterValue = string | number;
export interface FilterDefinition {
  key: string;
  label: string;
  options: readonly FilterOption[];
  allLabel?: string;
}
export type FilterBarQuery = Record<string, FilterValue | undefined>;
```

Every filter is a **static-option select over a scalar**. The branch list needs an **owning-tenant filter**
(FR-013) — a remote, searchable picker over the tenant dropdown. There are potentially hundreds of tenants, so
a static option list is not viable.

`shared/utils/list-query.ts` reinforces the limitation: `ListFilterValues = Record<string, string | number | undefined>`.

**Consequence**: feature 003's central claim — zero new shared components — does **not** carry over. This
feature is the first to need a filter control beyond a static select, and pretending otherwise would either
produce an unusable tenant filter or smuggle a one-off control into a feature folder where the next
cross-tenant feature could not reuse it.

**What gets added**:

| Addition                                 | Composed from                                                                                      | Tagus anchor                                                   |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Remote entity filter in `filter-bar`     | The existing `entity-select` component, already a `mat-autocomplete` over a `list-dropdown` source | `tagus/src/app/ui-kit/autocomplete`                            |
| `shared/components/working-hours-editor` | Per-day expansion panels + slide toggle + native time inputs                                       | `tagus/src/app/ui-kit/expansion`, `slide-toggle`, `form-field` |

A date-range filter was in the first draft of this plan and has been **removed** — see **R-111**. The branch
list has no working date filter to bind it to.

**Rationale**: Both additions are genuinely reusable. Cross-tenant lists are about to become the norm —
feature 005 needs the same tenant filter twice more. The working-hours editor is shared rather than
feature-local because the tenant-facing and vendor-facing surfaces will need the same control.

**Alternatives considered**:

- _Static tenant select populated by paging the full tenant list._ Rejected — violates FR-013 and Principle IV.
- _Free-text tenant ID input._ Rejected — unusable, and the operator does not know numeric IDs.
- _Keep all three inside `features/tenant-branches/`._ Rejected — feature 005 needs the tenant filter
  immediately, and duplicating it is exactly the copy-paste the constitution's Principle I forbids.

**Constitution note**: Principle III requires written rationale for a one-off visual or interaction pattern.
None of these three is one-off — each is a shared, reusable control composed from Tagus primitives, which is
what FR-055 requires. This section is that rationale.

---

## R-102 — The tenant detail screen has no tab structure

**Decision**: Introduce Material tabs on the tenant detail screen, ported from `tagus/src/app/ui-kit/tabs`, with
an **Overview** tab holding the current content and a **Branches** tab added beside it.

**Evidence**: `src/app/features/tenants/pages/tenant-detail/tenant-detail.component.html` contains no tab
markup — it is a flat card composition. FR-029 requires a Branches tab.

**Rationale**: Feature 005 adds an Admins tab to the same screen, so the tab shell is built once here and
extended there. Putting the branch list inside a tab rather than on a separate route keeps the tenant's
context (name, logo, active state) on screen while the operator works through its branches.

**Alternatives considered**:

- _A separate `/tenants/:id/branches` route._ Rejected — loses the tenant header context and creates a second
  place to navigate for something that is part of viewing a tenant.
- _An inline section below the overview._ Rejected — feature 005 adds a second collection to the same screen;
  two stacked lists on one page is worse than two tabs.

**Constraint**: The tab must lazy-load its content. The branch list must not be fetched when an operator opens
a tenant merely to read its overview (Principle IV).

---

## R-103 — The owners editor needs tenant-administrator data owned by feature 005

**Decision**: Create a minimal `TenantAdminsApiService` in this feature exposing **only** the by-tenant read
that the owners editor requires. Feature 005 extends that same service with full CRUD rather than creating a
second one.

**Evidence**: FR-041 requires the owners editor's candidates to be the administrators of the tenant being
edited. That data comes from `GET /tenant-admins/tenant/{tenantId}`, declared in
`Modules/TenantAdmin/routes/admin-api.php` — a different backend module, and the subject of feature 005.

**Rationale**: The alternative orderings are worse. Building the owners editor without candidate data is
impossible; deferring the owners editor contradicted the original decision **D-003**; and reordering so feature 005 ships
first would delay the entire Tenant module for a single dropdown. A read-only slice is small, and declaring it
here with the explicit note that 005 owns the full service prevents a duplicate service appearing later.

**Consequence (amended 2026-08-22)**: the by-tenant administrator listing still needs tenant-admin view
permission, but tenant show independently supplies current owners. Without that permission, current owners
remain visible/removable; only adding candidates is unavailable and explained.

**Alternatives considered**:

- _Duplicate a throwaway service inside this feature._ Rejected — guarantees two services for one resource.
- _Have the owners editor call the endpoint through a generic client._ Rejected — Principle I forbids
  components reaching HTTP outside a feature API service.

---

## R-104 — Branch export and import have the complete route set

**Decision**: Reuse `core/api/export-job.service` and `CrudApiService`'s job methods unchanged.

**Evidence**: `Modules/Tenant/routes/admin-api.php` declares, for tenant-branches, all six job routes:
`POST /export`, `GET /export/{job}/status`, `GET /export/{job}/download`, `POST /import`,
`POST /import/validate`, `GET /import/validate/{job}/status`. `TenantBranchExportJobStatus` and
`TenantBranchExportJobType` are already generated under `src/app/domain/enums/`.

**Rationale**: Worth verifying explicitly rather than assuming, because the sibling resource in feature 005
(tenant administrators) is missing three of these six, which forced that story to be deferred. Branches are
unaffected — the tooling works.

---

## R-105 — Branches have no `toggle-is-active`, and no active state at all

**Decision**: Ship no state-flip control on the branch list or detail, and no active-state field on the branch
forms.

**Evidence**: The tenant-branches route group declares no `toggle-is-active` route, and neither
`StoreTenantBranchRequest` nor `UpdateTenantBranchRequest` contains an `is_active` rule. `BaseTenantBranchResource`
emits no such field.

**Rationale**: The Tenants blueprint this feature clones _does_ have a state flip, so its absence here is
exactly the kind of thing a clone silently carries over. Recording it makes the omission deliberate.

---

## R-106 — The by-tenant route puts the literal segment first

**Decision**: Address the by-tenant listing as `tenant-branches/tenant/{tenantId}`.

**Evidence**: `Route::get('tenant/{tenantId}', 'getByTenantId')` — the path is
`/tenant-branches/tenant/{tenantId}`, **not** `/tenant-branches/{tenantId}/branches` and not
`/tenants/{id}/branches`. The same shape appears in feature 005 for administrators.

This is the third distinct segment-ordering convention in the Tenant module, after
`{id}/toggle-is-active` (identifier first) and `update-working-hours/{id}` (action first). A clone that guesses
will 404.

---

## R-107 — Working-hours and owners paths place the action before the identifier

**Decision**: Address them as `tenants/update-working-hours/{id}` and `tenants/update-owners/{id}`, both `PUT`.

**Evidence**: `Modules/Tenant/routes/admin-api.php`. This was flagged as **R-007** in feature 003's research as
a trap to remember when the deferred stories returned. They have returned; this is the payoff.

**Consequence**: `CrudApiService` has no method shape for "action segment before identifier". Both go on
`TenantsApiService` as explicit methods with hand-written paths, and the service spec asserts both paths
verbatim — the single highest-risk error in this feature.

---

## R-108 — Trading-hours day values come from a generated enum

**Decision**: Render the seven days from the generated `WeekDay` enum, labelled from the application's i18n
layer.

**Evidence**: `UpdateWorkingHoursRequest` validates `working_days.*.day` against `WeekDay::cases()`.
`src/app/domain/enums/week-day.ts` is already generated. Time values are validated `date_format:H:i` — 24-hour,
no seconds, matching FR-036.

**Rationale**: FR-034 requires day _names_ from our own translation layer, because the PHP `label()` methods
return translation keys rather than copy. The generated enum supplies the values; i18n supplies the words.

---

## R-109 — The branch address carries fields the forms cannot set

**Decision**: Capture only street address, latitude and longitude on the forms. Display the remaining address
fields on the detail screen when the platform supplies them, and never present them as editable.

**Evidence**: `BranchAddressResource` emits `type`, `label`, `phone`, `city_id`, `state_id`, `country_id` and
`postal_code`, but neither branch form request contains a rule for any of them — only `address.address`,
`address.latitude` and `address.longitude` are accepted.

**Rationale**: Matches **A-006**. Rendering an editable control the platform would silently discard is worse
than not offering it.

---

## R-110 — Money, sorting and tenant-header rules

**Decision**: No special handling; recorded to satisfy the constitution's requirement that each plan address
every principle explicitly.

**Evidence**: No branch field is a `DECIMAL`, so Principle I's string-money rule has nothing to apply to. The
branch list controller passes filters, relations, counts and page size only — no sort parameter (**A-001**).
No `X-Tenant-ID` header is sent; the owning tenant travels as an ordinary `tenant_id` field and `tenantId`
filter, which is legitimate on this surface (FR-063, Principle V).

**Note on Principle V**: this is the first feature where the "every cross-tenant list must display the owning
tenant" obligation actually binds. In feature 003 the tenant _was_ the scope, so it was vacuous. Here it is
FR-012 and **SC-001**, and it is satisfiable directly: `indexWith()` eager-loads the `tenant` relation and
`BaseTenantBranchResource` emits it with id, name, slug, email, phone and image — everything an
owning-tenant cell needs, with no extra request.

---

## R-111 — Three of the five branch list filters are silently discarded

**Decision**: Offer exactly **two** filters on the branch list — free-text search and owning tenant. Drop the
created-between range, created-by and updated-by entirely, and drop the date-range filter-bar extension with
them.

**Evidence**: `TenantBranchController::indexFilters()` accepts
`['search', 'tenantId', 'tenant_id', 'createdBetween', 'createdBy', 'updatedBy']`. But
`Modules/Tenant/App/Filters/TenantBranchFilter.php` — which extends `ModelFilter` — declares only two methods:

```php
public function tenantId($value)  { … }
public function search($value)    { … }
```

`ModelFilter` dispatches a filter key to a method of the same name (converting snake_case to camelCase) and
**ignores any key with no matching method**. `createdBetween`, `createdBy` and `updatedBy` therefore reach the
filter and do nothing. `createdBetween` is implemented in `UserFilter` and `PlatformSettingFilter`, so it is a
real convention elsewhere — it simply was never written for branches.

`tenant_id` and `tenantId` both resolve to the same `tenantId()` method, so either spelling works; the
interface sends the camelCase form for consistency with the rest of the application.

**Impact on the spec**: **FR-008** listed five filters. Only two of them do anything. Amended — see
[plan.md](./plan.md) § Spec Amendments. **SC-004** ("100% of the filters the platform accepts are available")
is unaffected in wording but now means two rather than five.

**Impact on the plan**: this removes the **date-range filter-bar extension** from scope. The shared additions
drop from three to two (**R-101**), and the Material date adapter registration named in the first draft of the
Technical Context is no longer needed.

**Rationale**: Shipping a filter that silently returns unfiltered results is worse than shipping no filter —
the operator cannot tell the difference between "no branches were created in that window" and "the filter did
nothing". Building three inert controls plus a shared date-range component to drive them would be pure waste.

**Alternatives considered**:

- _Build the controls anyway so the UI is ready when the backend catches up._ Rejected — they would ship
  actively misleading for however long that takes.
- _Filter client-side on the returned page._ Rejected outright — filters a single page, not the collection, so
  results would be wrong; also violates Principle IV.

Recorded as **OPEN-14**.

---

## Open items after Phase 0

- **OPEN-6**, **OPEN-7**, **OPEN-8** — carried from the spec, all backend follow-ups, none blocking.
- **OPEN-13** _(new)_ — This feature adds a read-only `TenantAdminsApiService` that feature 005 must extend
  rather than replace (**R-103**). If 005 is implemented by a different developer or session, that constraint
  must be honoured or the application ends up with two services for one resource.
- **OPEN-14** _(new)_ — The branch list controller accepts `createdBetween`, `createdBy` and `updatedBy`, but
  `TenantBranchFilter` implements none of them, so all three are silently discarded (**R-111**). Recommend
  implementing them — `createdBetween` already exists in `UserFilter` and `PlatformSettingFilter` and can be
  copied — or removing them from `indexFilters()` so the contract stops advertising filters that do nothing.
  Non-blocking; the interface ships the two filters that work.
