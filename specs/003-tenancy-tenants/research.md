# Phase 0 Research: Tenancy — Tenants

**Feature**: [spec.md](./spec.md) · **Date**: 2026-08-21

All findings below were verified by reading backend source under `Laravel-Multitenancy-Ecommerce-Single-DB/`
and existing frontend source under `src/app/`. Nothing here is inferred from prose documentation.

---

## R-001 — The tenant list does not return `email`, `phone`, or `updated_at`

**Decision**: Drop the email and phone columns from the list screen. Show them on the detail screen only.

**Evidence**:

- `Modules/Tenant/App/Http/Controllers/Admin/TenantController.php` — `indexSelected()` returns
  `['id', 'code', 'image', 'type', 'is_active', 'created_at']`.
- `Modules/BaseModule/App/Http/Controllers/BaseController.php:117` passes it to the service as `selected:`.
- `Modules/BaseModule/App/Repositories/…::applyQueryOptions()` applies it verbatim:
  `if (! empty($selected)) { $query->select($selected); }`.
- `BaseTenantResource::toArray()` nonetheless emits `email`, `phone`, `updated_at` and `users_count`.

Because the columns are never selected, those three keys serialize as `null` on **every** list row. `users_count`
survives because `indexWithCount(): ['users']` adds it as a subquery select rather than a column.

**Impact on the spec**: **FR-012** listed phone and email as list columns and **FR-014** required phone to render
left-to-right on the list. Neither is satisfiable. Both are amended — see [plan.md](./plan.md) § Spec Amendments.
`updated_at` was only ever a detail field, so it is unaffected.

**Rationale**: Rendering a permanently empty column is worse than omitting it — it reads as missing data rather
than as an unavailable field, and it costs horizontal space that the identity and type columns need at tablet width.

**Alternatives considered**:

- _Render the columns and show a dash._ Rejected — indistinguishable from a tenant that genuinely has no email,
  and every row would show it.
- _Fetch each row's detail to fill the columns._ Rejected outright — N+1 requests per page, violates Principle IV.
- _Ask for a backend change before building._ Recorded as the follow-up in **OPEN-5**, but not a blocker: the
  list is useful without those two columns, and search still matches on email and phone server-side even though
  they are not returned.

**Note**: The search filter still matches `email` and `phone` (`TenantFilter::search()` queries both). An operator
can therefore find a tenant by an email address the list will not display. This is acceptable and worth a
translated hint on the search field.

---

## R-002 — The detail response _does_ carry `translations`, so the edit form can be pre-filled

**Decision**: Build the edit form pre-filled from `GET /tenants/{id}`, using the `translations` array for the
per-locale name fields.

**Evidence**: `TenantResource::toArray()` emits `'translations' => $this->translations` **unconditionally** — it is
not behind a `whenLoaded()`. `showSelected()` returns `[]`, so no column select is applied and the full row is
loaded. `Tenant::$translatedAttributes` includes `name` and `slug`.

This narrows the scope of constraint #1 in `admin-dashboard-frontend-documentation/features/tenants.md`: five of the six `whenLoaded()`
fields (`working_hours`, `working_days`, `day_off`, `owners`, `tenant_admins`, plus the two audit actors) are
indeed always absent, but `translations` is not among them. It always arrives.

**Rationale**: This is what makes User Story 2's acceptance scenario 6 ("every field is pre-filled") achievable.
Had translations been gated too, the edit form would have had the same blind-overwrite problem that deferred
Stories 4 and 5.

**Alternatives considered**: Reading names from the list row's `name` field — rejected, that is only the _current
locale's_ translation, so editing in English would silently blank the Arabic name.

---

## R-003 — `updateMultipart()` already resolves OPEN-3

**Decision**: Close **OPEN-3**. Use the existing `CrudApiService.updateMultipart()`.

**Evidence**: `src/app/core/api/crud-api.service.ts:86-93`:

```ts
updateMultipart(id, formData, options) {
  formData.set('_method', 'PUT');
  return this.api.post<TResource>(`${this.resourcePath}/${id}`, formData, options);
}
```

The method-spoofing workaround for "`PUT` cannot carry a file upload" is already implemented and already used by
`AdminsApiService.update()`, which branches to it whenever the payload contains a `File`. Tenants clones that branch.

**Rationale**: The problem was solved in the administration slice; the spec recorded it as open only because it was
written from the backend contract rather than from the existing frontend. No new work.

---

## R-004 — Every building block this feature needs already exists

**Decision**: Add **zero** new shared components. Tenants is a pure clone of the Admins blueprint.

**Evidence** — each spec requirement mapped to the component that already satisfies it:

| Need                                            | Existing block                                                                                                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List table, stacked cards under 768px           | `shared/components/data-table`                                                                                                                                      |
| Search + type + active filters, URL-bound       | `shared/components/filter-bar` + `shared/utils/list-query` + `list-page`                                                                                            |
| Loading / empty / error / not-found states      | `loading-block`, `empty-state`, `error-state`, `not-found-state`, `inline-state`                                                                                    |
| Per-locale name tabs with correct `dir`         | `shared/components/translatable-input`                                                                                                                              |
| Logo picker with size preflight                 | `shared/components/avatar-field`                                                                                                                                    |
| Active chip, type chip                          | `shared/components/status-chip`                                                                                                                                     |
| Logo-or-initials identity cell                  | `shared/components/user-info` + `shared/utils/person-initials`                                                                                                      |
| Standard confirm (state flip)                   | `shared/components/confirm-dialog` + `confirm-action`                                                                                                               |
| **Typed-name confirm (D-002 delete)**           | `shared/components/type-to-confirm-dialog` — already built, already in Tagus `.create-dialog-box` chrome, confirm button disabled until `typed() === expectedValue` |
| Export button with job phases                   | `shared/components/export-button` + `core/api/export-job.service`                                                                                                   |
| Import dialog                                   | `shared/components/import-dialog`                                                                                                                                   |
| Routes with permission + unsaved-changes guards | `shared/utils/crud-routes`                                                                                                                                          |
| 422 field mapping                               | `shared/forms/form-errors` + `focus-first-invalid`                                                                                                                  |
| Phone format validation                         | `shared/validators/phone-e164.validator`                                                                                                                            |

**Rationale**: The single most valuable property of this feature is that it proves the Admins blueprint clones
cleanly. Introducing a new component here would be a signal the blueprint is wrong, not that Tenants is special.

**Consequence for design fidelity (FR-056–FR-058)**: satisfied structurally rather than by effort. Every block
above was already ported from `/tagus` during Phases 2–4 and carries its Tagus SCSS. Because Stories 4 and 5 are
deferred (**D-001**), the two components that had _no_ Tagus precedent — the seven-day trading-hours repeater and
the owners multi-select — are out of scope. **Nothing in this feature requires composing a new pattern from
Tagus primitives.** FR-057 reduces to reusing `type-to-confirm-dialog` as built.

**Alternatives considered**: A tenant-specific list component with a bespoke identity cell — rejected, `user-info`
already renders avatar-or-initials plus two lines of text, which is exactly the tenant identity cell.

---

## R-005 — `toggle-is-active` is `PUT`, and the verb is already a declared option

**Decision**: Construct `TenantsApiService` with `{ toggleActiveVerb: 'PUT' }` and the default
`toggleActivePath: 'toggle-is-active'`.

**Evidence**: `Modules/Tenant/routes/admin-api.php` — `Route::put('/{id}/toggle-is-active', 'toggleIsActive')`.
`CrudApiService` already models this: `ToggleActiveVerb = 'PATCH' | 'PUT' | 'POST'`, defaulting to `PATCH`, with
the comment "PATCH on 9 resources, PUT on 3 (Tenants/Vendors), POST on 1". Admins overrides to
`POST` + `toggle-status`; Tenants overrides the verb only.

**Rationale**: The irregularity is encoded once per service, as designed. Nothing new is needed.

---

## R-006 — Route ordering confirms `/list-dropdown` and `/export` resolve before `/{id}`

**Decision**: No client-side workaround needed; the standard `CrudApiService` paths are correct.

**Evidence**: In `Modules/Tenant/routes/admin-api.php`, `GET /{id}` is declared **last** in the group, after
`/list-dropdown`, `/export/…` and `/import/…`. Laravel matches in declaration order, so the literal segments win.

**Rationale**: Worth verifying rather than assuming — a resource that declared `/{id}` first would swallow
`/list-dropdown` and silently 404, and this feature is the source of the application-wide tenant picker (FR-066).

---

## R-007 — The two sub-resource routes invert the usual segment order

**Decision**: Not applicable to this feature — both are deferred under **D-001**. Recorded so the trap is not
rediscovered when Stories 4 and 5 return.

**Evidence**: `PUT /tenants/update-working-hours/{id}` and `PUT /tenants/update-owners/{id}` place the action
segment **before** the identifier, unlike `PUT /tenants/{id}/toggle-is-active`. A naive
`${resourcePath}/${id}/update-working-hours` returns 404.

---

## R-008 — Export job status is an enum _name_, and the enum is already generated

**Decision**: Reuse `core/api/export-job.service` and the generated `tenant-export-job-status` enum unchanged.

**Evidence**: `src/app/domain/enums/tenant-export-job-status.ts` exists (generated). `config/config.php` sets
`export_job_expiry_hours => 24`. `TenantService` returns a `400` with `tenant::app.export.no_tenants_found` when
an export matches zero rows, dispatching no job — the same shape as Admins' `no_admins_found`, which
`export-button` already handles.

---

## R-009 — Generated artifacts already cover this feature

**Decision**: No `npm run gen:types` run is required for this feature.

**Evidence**: `src/app/domain/enums/tenant-type-enum.ts` and `week-day.ts` are present. All eight `tenants.*`
permission keys are present in `src/app/core/authorization/permission-keys.ts` (lines 211–218), including the two
that back no route. `npm run gen:types:check` must still pass before merge per the constitution, but nothing in
this feature requires regeneration.

**Consequence for FR-067**: `tenants.act-as` and `tenants.cross-tenant` exist in the generated union, so they are
_typeable_. The requirement is enforced by review and by `tenants.permissions.ts` simply not declaring them —
the feature's permission constant is the allowlist.

---

## R-010 — Money and tenant-scoping rules are not engaged by this feature

**Decision**: No special handling required; recorded to satisfy the constitution's requirement that each plan
address every principle explicitly.

**Evidence**: The tenant payload carries no `DECIMAL` field, so the string-money rule (Principle I) has nothing to
apply to. `Tenant` has no `tenant_id` column — it _is_ the scope — so no `?tenantId=` filter and no `tenant_id`
payload field exist here, and no `X-Tenant-ID` header is sent (Principle V, FR-065). The cross-tenant
"show the owning tenant" obligation does not apply, because the owning tenant of a tenant row is itself.

---

## Open items after Phase 0

- **OPEN-5** _(new)_ — The tenant list's column select omits `email`, `phone` and `updated_at` while its resource
  still emits those keys, producing three permanently-null fields. Recommend adding them to `indexSelected()`
  so the list can show contact details, or removing them from `BaseTenantResource` so the contract stops
  advertising fields it never fills. Not a blocker; **R-001** ships around it.
- **OPEN-3** — **Closed** by **R-003**.
- **OPEN-4** — Remains dormant; reopens with **D-001**.
