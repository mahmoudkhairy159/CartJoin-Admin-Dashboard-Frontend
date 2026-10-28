# Implementation Plan: Tenancy — Branches, Trading Hours & Owners

> **Contract correction (2026-08-22):** D-003's blind-editor premise is superseded. Tenant show now
> eager-loads `workingHours.slots` and `owners`; both editors pre-fill. `owner_ids: []` is valid because
> `UpdateTenantOwnerRequest` has no `min:1`. Historical planning statements below are amended accordingly.

**Branch**: `004-tenancy-completion` | **Date**: 2026-08-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-tenancy-completion/spec.md`

## Summary

Complete the Tenant module: a cross-tenant Tenant Branches area (list, detail, create, edit, delete, by-tenant
view, async export/import), the trading-hours and owners editors that decision **D-003** brought back into
scope, and a tabbed tenant detail screen that hosts the by-tenant branch list.

The defining difference from feature 003: **this feature adds shared components.** Feature 003's central claim
was that Tenants cloned the Admins blueprint with zero additions to `src/app/shared/`. That does not carry
over. The branch list needs a remote tenant picker, and `filter-bar` models every filter as a static-option
select over a scalar — it cannot express one (**R-101**). That filter and a working-hours editor are added as
shared, reusable pieces composed from Tagus primitives. Feature 005 needs the tenant filter twice more, so
building it here is what stops it being copy-pasted three times.

Three route-shape traps are documented and asserted in tests, because the Tenant module uses three different
segment orderings and a clone that guesses will 404 (**R-106**, **R-107**).

**Phase 0 shrank this feature.** Three of the five branch list filters named in the spec are accepted by the
controller but implemented nowhere, so they silently return unfiltered results (**R-111**). Dropping them also
drops the date-range filter control that would have driven one of them — the shared additions fall from three
to two, and no Material date adapter is needed.

## Spec Amendments

Phase 0 verification invalidated one requirement. It is amended here rather than silently dropped; the spec
file has been updated to match.

| ID         | Was                                                                                              | Now                                                       | Source                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **FR-008** | The list offers five filters: search, owning tenant, created-by, updated-by, creation-date range | The list offers exactly **two**: search and owning tenant | **R-111** — `TenantBranchFilter` implements only `search()` and `tenantId()`; the other three keys reach the filter and are ignored |

## Technical Context

**Language/Version**: TypeScript 5.x, Angular 22.1 — standalone components, zoneless, `bootstrapApplication()`

**Primary Dependencies**: Angular Material (M3 `mat.theme()`), `@ngx-translate/core`, RxJS at the HTTP boundary,
SCSS. **No new third-party dependency, and no new Angular Material provider** — the date adapter named in the
first draft is no longer needed now that the date-range filter is out of scope (**R-111**).

**Storage**: None client-side beyond the existing session token. Filter and paging state lives in the URL query.

**Testing**: Vitest via `@angular/build:unit-test`. Single file: `ng test --filter <pattern>`.

**Target Platform**: Evergreen browsers, desktop and mobile widths, light + dark, LTR + RTL.

**Performance Goals**: Every screen behind a lazy route. Server-side paging, default 10 rows. The tenant
detail's Branches tab must not fetch until the tab is opened. Export polling reuses the existing shared
interval, budget and teardown.

**Constraints**: No `HttpClient` in components. No hand-written enum values or permission keys. No
`X-Tenant-ID`. 403/404 never end the session. Branch phone, email and timestamps are never returned by the
platform (**B-001**) and must not be rendered as empty columns.

**Scale/Scope**: 6 routes, 6 page/tab components, 2 API services (one minimal), 2 new shared components,
2 branch list filters, 6 permission keys. Realistic branch population is low thousands across all tenants.

## Constitution Check

_GATE: evaluated before Phase 0 and re-evaluated after Phase 1. Both passes below._

| Principle                                        | Gate                                                                                                                                                | Pre-Phase-0                                    | Post-Phase-1                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **I. Code Quality Is Explicit**                  | Components delegate; API services extend `CrudApiService<T>`; no `any`; generated enums and keys only; no money arithmetic                          | PASS                                           | PASS — `TenantBranchesApiService` extends the base; working-hours/owners methods are explicit overrides on `TenantsApiService` because their paths do not fit the base shape (**R-107**); `WeekDay` and `BranchAddressType` come from generated enums; no `DECIMAL` field exists (**R-110**)                                               |
| **II. Tests Define Expected Behavior**           | Service specs assert paths and verbs against route files; list and form component specs; failing test first                                         | PASS                                           | PASS — see § Testing Strategy. All three route-shape traps are asserted verbatim                                                                                                                                                                                                                                                           |
| **III. UX Consistency Is A Product Requirement** | Shared design system; loading/empty/error/permission-denied everywhere; destructive actions confirmed; 422 mapped; i18n; light/dark/RTL             | ⚠️ **Needs rationale** — new shared components | PASS — rationale recorded in **R-101**. Neither is a one-off: each is a reusable control composed from Tagus primitives (`autocomplete`, `expansion`, `slide-toggle`), which is exactly what FR-055 requires                                                                                                                               |
| **IV. Performance Budgets Are Enforced**         | Lazy routes; server-side paging; no new dependency; declared poll interval and stop condition; explicit teardown                                    | PASS                                           | PASS — all routes lazy; the Branches tab defers its fetch until opened; no new package (**Technical Context**); export polling reuses the existing bounded service                                                                                                                                                                         |
| **V. Tenant Boundaries Are Non-Negotiable**      | No `X-Tenant-ID`; no multi-guard machinery; **every cross-tenant list shows its owning tenant**; scope from a typed source; filter state in the URL | PASS                                           | PASS — **first feature where this binds non-vacuously.** FR-012 and SC-001 require the owning tenant on every branch row; the platform eager-loads the `tenant` relation and emits it in full, so it is satisfiable with no extra request (**R-110**). Tenant scope comes from a typed route param or an explicit selection, never a label |

**Violations requiring justification**: one, resolved. The new shared components initially read as a
Principle III concern. They are not a one-off pattern — they are shared, reusable, Tagus-composed controls, and
FR-055 anticipates exactly this. Recorded in **R-101** rather than tracked as a violation, so Complexity
Tracking stays empty.

**Standing obligations for `/speckit-tasks`**: `npm test`, `npm run build`, `npm run gen:types:check` before
merge; a visual verification note covering light, dark and RTL.

## Project Structure

### Documentation (this feature)

```text
specs/004-tenancy-completion/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── tenant-branches-api.md
├── checklists/requirements.md
└── tasks.md             # Phase 2 — NOT created by /speckit-plan
```

### Source Code (repository root)

```text
src/app/features/tenant-branches/
├── tenant-branches.permissions.ts
├── tenant-branches.routes.ts
├── models/
│   ├── tenant-branch-filters.model.ts    # search + tenantId ONLY — the two the platform applies (B-004)
│   └── tenant-branch-payload.model.ts    # create carries tenant_id; update does not
├── pages/
│   ├── tenant-branch-list/
│   ├── tenant-branch-detail/
│   └── tenant-branch-form/
└── services/
    └── tenant-branches-api.service.ts

src/app/features/tenant-admins/            # minimal read-only slice; feature 005 EXTENDS this (R-103)
└── services/
    └── tenant-admins-api.service.ts       # listByTenant() only

src/app/features/tenants/                  # extended, not replaced
├── pages/tenant-detail/
│   └── tabs/tenant-branches-tab/          # by-tenant list, lazy
├── pages/tenant-working-hours/
├── pages/tenant-owners/
└── services/tenants-api.service.ts        # + updateWorkingHours(), updateOwners()

src/app/shared/components/
├── filter-bar/                            # extended: remote entity filter (no date range — R-111)
└── working-hours-editor/                  # new

src/app/domain/models/
├── tenant-branch.model.ts
├── working-hours.model.ts
└── tenant-admin.model.ts                  # minimal; feature 005 extends

public/i18n/{en,ar}.json                   # tenantBranches, tenants.workingHours, tenants.owners subtrees
```

**Structure Decision**: Branches get their own feature folder because they are a first-class resource with
their own routes and permissions. The working-hours and owners editors live **inside** `features/tenants/`
because they edit a tenant, are gated on the tenant edit permission, and are reached from the tenant detail
screen — they are not their own resource. The tenant-admins slice is deliberately minimal and carries a comment
pointing at **R-103** so feature 005 extends rather than duplicates it.

## Design Fidelity Approach (FR-054–FR-056)

| Screen               | Composition                                                                                                         | Tagus lineage                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Branches tab         | the same list composition minus the owning-tenant column and filter                                                 | `ui-kit/tabs`                                                  |
| Branch list          | `filter-bar` (extended) + `data-table` + `user-info` for the owning-tenant cell + `export-button` + `import-dialog` | `ui-kit/autocomplete`, `tables/data-table`                     |
| Branch detail        | `entity-card` + `not-found-state`                                                                                   | `pages/profile`, `ui-kit/cards`                                |
| Branch form          | `translatable-input` + `entity-select` (tenant) + coordinate inputs in `.tagus-form-group`                          | `forms/advanced-form`, `ui-kit/form-field`                     |
| Tenant detail tabs   | Material tabs                                                                                                       | `ui-kit/tabs`                                                  |
| Working-hours editor | Per-day expansion panels + slide toggle + time inputs                                                               | `ui-kit/expansion`, `ui-kit/slide-toggle`, `ui-kit/form-field` |
| Owners editor        | Autocomplete + chips for the selected set                                                                           | `ui-kit/autocomplete`, `ui-kit/chips`                          |
| Confirmations        | `confirm-dialog`; `type-to-confirm-dialog` not needed here                                                          | already ported                                                 |

The owning-tenant cell reuses `user-info`, which already renders image-or-initials plus two lines — the same
shape a tenant identity needs.

## Key Implementation Decisions

1. **`TenantBranchesApiService extends CrudApiService<TenantBranch, number, TenantBranchListItem>`** with
   `super(api, 'tenant-branches')`. **No `toggleActiveVerb`** — branches have no active state at all
   (**R-105**).

2. **`listByTenant(tenantId, query)` is an explicit method** addressing
   `tenant-branches/tenant/{tenantId}` — literal segment before the identifier (**R-106**).

3. **Working hours and owners are explicit methods on `TenantsApiService`**, not on any base class, because
   `tenants/update-working-hours/{id}` and `tenants/update-owners/{id}` put the action **before** the
   identifier (**R-107**). `CrudApiService` has no shape for this. Both paths are asserted verbatim in the
   service spec — the highest-risk error in the feature.

4. **`tenant_id` is stripped in `toBranchUpdatePayload()`**, not merely hidden in the template, so a stale form
   model can never submit it (FR-022).

5. **`filter-bar` gains a discriminated `FilterDefinition` union** — `{ kind: 'select' }` (today's behaviour,
   the default so no existing caller changes) and `{ kind: 'entity' }` backed by an `EntitySelectSource`.
   `ListFilterValues` stays a scalar record, since the entity filter emits an id. Existing callers in features
   002 and 003 must keep compiling unchanged; their specs are the regression guard.

6. **Only `search` and `tenantId` are sent.** `createdBetween`, `createdBy` and `updatedBy` are never
   constructed, never parsed from the URL, and never rendered as controls (**R-111**, FR-008).

7. **The Branches tab defers its first fetch until the tab is selected**, so opening a tenant to read its
   overview costs no branch request (Principle IV).

8. **Additional owner candidates come from `TenantAdminsApiService`** (**R-103**). Without tenant-admin view
   permission, current embedded owners remain visible and removable, while only the add-candidate control is
   unavailable with an explanation.

9. **No sort is wired.** `readListQuery` parses sort generically, but no branch column is sortable and the
   branch query record omits both params (FR-014, **A-001**).

## Testing Strategy

**`tenant-branches-api.service.spec.ts`** — every path and verb against
[contracts/tenant-branches-api.md](./contracts/tenant-branches-api.md): `listByTenant` addresses
`tenant-branches/tenant/{tenantId}` and **not** `tenant-branches/{id}/…`; `tenant_id` is present on create and
absent from update even when supplied; `search` and `tenantId` serialize with the correct casing; no sort
params and no discarded-filter params are ever sent; export carries the current filters; job status parses from
the enum name string.

**`tenants-api.service.spec.ts` (extended)** — `updateWorkingHours` issues `PUT` to
`tenants/update-working-hours/{id}` and **not** `tenants/{id}/update-working-hours`; `updateOwners` likewise;
both send all seven days / the full owner array; an empty `owner_ids` reaches the wire as a valid replacement.

**`tenant-branch-list.component.spec.ts`** — five states; **both** filters round-trip through the URL with a
page reset; **every row renders its owning tenant** (SC-001 guard); **no phone, email or timestamp column is
rendered** (**B-001** guard); **no created-between, created-by or updated-by control is rendered and no such
param is ever sent** (**R-111** guard); no column is sortable.

**`tenant-branch-form.component.spec.ts`** — tenant selector required on create, absent on edit; coordinate
bounds accepted at exactly ±90/±180 and rejected beyond; per-locale duplicate-name 422 maps onto the right
locale field; the phone/email "not returned by the platform" note is present (FR-028); unsaved-changes.

**`working-hours-editor.component.spec.ts`** — all seven days render in enum order with returned values
pre-filled and missing days closed; an open day with no slot blocks
save (**B-002** — the platform will not catch this); start-not-before-end blocked; closed day clears its slots;
all seven days submitted; the replace-not-amend notice renders before any interaction.

**`tenant-owners.component.spec.ts`** — current owners pre-selected with name/email; explicit zero-owner
state; removing the final owner submits an empty replacement; no-administrators and cannot-view-candidates
states remain explanatory.

**`filter-bar.component.spec.ts` (extended)** — the three filter kinds render and emit correctly, and existing
select-only callers behave unchanged.

**`tenant-branches-tab.component.spec.ts`** — no owning-tenant column; no fetch until the tab is selected; the
add action pre-selects and fixes the tenant.

**Accepted gaps**: none.

## Phase 1 Artifacts

- [data-model.md](./data-model.md) — entities, nullability, validation, the three route shapes
- [contracts/tenant-branches-api.md](./contracts/tenant-branches-api.md) — endpoints, payloads, status codes
- [quickstart.md](./quickstart.md) — runnable validation scenarios

## Open Items Carried Forward

| ID                                                                                                                              | Status                                                                  | Owner     |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------- |
| **OPEN-6** — branch list _and detail_ return no phone, email or timestamps                                                      | Open, non-blocking; FR-015/018/028 ship around it                       | Backend   |
| ~~**OPEN-7** — no read path for trading hours or owners~~                                                                       | Resolved 2026-08-22 by tenant-show eager loads; see corrected **D-003** | Backend   |
| **OPEN-8** — the platform's slots-required check is inert                                                                       | Open; FR-035 enforces client-side                                       | Backend   |
| **OPEN-13** _(new)_ — feature 005 must extend, not replace, the minimal `TenantAdminsApiService`                                | Open; a note in the file plus a task in 005                             | This repo |
| **OPEN-14** _(new)_ — `createdBetween`, `createdBy`, `updatedBy` accepted by the branch controller but implemented in no filter | Open, non-blocking; FR-008 amended to the two filters that work         | Backend   |
