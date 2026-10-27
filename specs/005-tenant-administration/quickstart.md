# Quickstart: Validating Tenant Administration

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Contract**: [contracts/tenant-administration-api.md](./contracts/tenant-administration-api.md)

Field shapes live in [data-model.md](./data-model.md); this is the run guide.

## Prerequisites

**Feature 004 must be merged first.** This feature depends on its `filter-bar` entity variant, its tenant-detail
tab shell, and its read-only `TenantAdminsApiService` (**R-208**).

- Backend running at the configured `/api/admin/v1` base.
- An operator granted `tenant-roles.{show,create,update,destroy}` and
  `tenant-admins.{show,create,update,destroy}`.
- A second granted **only** `tenant-roles.show` + `tenant-admins.show`.
- A third granted `tenant-admins.show` + `tenant-admins.update` but **not** `tenant-admins.destroy`, to prove
  the deactivate/restore asymmetry.
- A fourth granted `tenant-admins.*` but **not** `tenant-roles.show`, to prove the permission picker still works.
- At least two tenants, each with several roles and administrators, and one administrator who has self-deleted.

## Automated checks

```bash
npm test
```

```bash
npm run build
```

```bash
npm run gen:types:check
```

While iterating:

```bash
ng test --filter tenant-admins-api.service
```

## Manual validation

```bash
ng serve
```

### 1. Tenant roles — _User Story 1_

Open **Tenant Administration → Tenant Roles**.

- **With no tenant selected, a "choose a tenant" prompt appears and no rows render** (**R-203**, FR-008).
- Select a tenant. **Its name appears prominently in the screen header**, and only its roles are listed.
  `?tenantId=` appears in the address; reload — it survives.
- Sort by creation date, then reverse it. `?sortBy=` and `?sortDirection=` appear in the address (**R-201**).
- **Confirm the name, description and admin-count headers are NOT sortable** — only id, created and updated are.
- Create a role: choose a tenant, name it in both locales, pick **"grant everything"** → the permission picker
  hides and no selection is required.
- Create another with **"custom"** → a selection is required before submit.
- Confirm the permission groups render with readable labels, grouped by area.
- Try a role name already used **by a different tenant** — it is **refused** (**C-004**). This looks wrong but
  matches the platform; the message is surfaced as-is.
- Open a role for edit. **Confirm no tenant selector is present.**
- Delete a role held by administrators — the confirmation states how many hold it.

### 2. Tenant admins list — _User Story 2_

Open **Tenant Administration → Tenant Admins**.

- **Every row shows its owning tenant by name.** Open the network tab and reload: there must be **exactly one**
  tenant-lookup request regardless of how many rows render (**SC-011**, **R-203**).
- Apply each of the six filters, then several together. All appear in the address and survive reload.
- Filter by tenant, then open the role filter — **its options are scoped to that tenant**.
- Clear the tenant filter — role options now span all tenants, each labelled with its tenant.
- **Confirm there is no phone, username, sign-in-history or timestamp column** (**C-001**).
- **Confirm there is no export or import control anywhere** (**D-004**).
- Open an administrator's detail — phone, username, address, verification state and sign-in history **are** all
  present here.

### 3. Tenant admin create and edit — _User Story 3_

- Open the create form. **With no tenant chosen, the role selector is unavailable** and says a tenant must be
  chosen first.
- Choose tenant A — the role selector offers **only tenant A's roles**.
- Choose a role, then **change the tenant to B — the role selection clears** (**SC-002**). This is the single
  most important check in this story.
- Choose a tenant with no roles — the selector is empty and directs you to create one.
- Submit an email already used by an administrator **of the same tenant** → refused on the email field.
- Submit that same email under a **different** tenant → **succeeds** (**C-003**).
- Submit a password missing a symbol → rejected before the request.
- Set a birth date of today → rejected.
- Attach an avatar over 15,360,000 bytes → rejected before upload.
- Fill only the address label, leaving the street blank → the street becomes required.
- Edit an administrator — the password is optional; saving without one keeps the existing password.
- Change a field and navigate away → asked to confirm.

### 4. Lifecycle actions — _User Story 4_

- Deactivate an administrator behind its confirmation; the state updates.
- Open the self-deleted administrator's **detail screen** — the restore action is offered. Confirm it is **not**
  offered on any list row (the field it depends on is detail-only).
- Confirm restore is **not** offered for an administrator who did not self-delete.
- **Sign in as the third account** (edit but not delete): **restore is available, deactivate and delete are
  not** (**C-008**). Counter-intuitive, and correct.

### 5. Admins tab — _User Story 5_

- Open a tenant's detail screen. It now has an **Admins** tab beside Overview and Branches.
- **Open the network tab, then select the Admins tab** — the request fires only now, not on page load.
- Only that tenant's administrators are listed. **No owning-tenant column.**
- Use the tab's add action — the form opens with the tenant pre-selected **and the role selector already
  scoped to it**.

### 6. Permission gating — _User Story 6_

Sign in as the second (view-only) account.

- Both lists and both detail screens work; every mutating control is **absent**.
- Visit `/tenant-admins/new` directly → refused, still signed in.

Sign in as the fourth account (`tenant-admins.*` but no `tenant-roles.show`).

- The Tenant Roles screens are unreachable.
- **The administrator form's role selector still works**, because the catalogue is authentication-gated only
  (**C-009**).

> **Blocked by F005-OPEN-19:** source inspection confirms the catalogue is auth-only, but the
> selector needs role entities from `TenantRoleController::index`, which is explicitly gated by
> `tenant-roles.show`. The implemented form shows a translated unavailable state on that 403;
> this scenario needs a backend/product contract change before it can pass.

### 7. Appearance and direction

Both lists, both detail screens, both forms and the Admins tab:

- Light and dark; LTR and RTL; desktop and narrow (stacked cards under 768px).

### 8. Regression — feature 004

- Open **Branches** and the tenant detail's **Branches** tab; both still work.
- Confirm only **one** `TenantAdminsApiService` exists in the codebase — this feature extends feature 004's, it
  does not add a second (**OPEN-13**).

## Out of scope — should NOT be present

Deferred under **D-004**; their absence is a requirement (FR-018a):

- No export control on the tenant-admins screens.
- No import control on the tenant-admins screens.
- No request to `/tenant-admins/export`, `/tenant-admins/import` or `/tenant-admins/import/validate`.
- No export control on the tenant-roles screens either (the platform has none — FR-018).

## Definition of done

- [x] `npm test`, `npm run build`, `npm run gen:types:check` pass
- [ ] All eight sections above verified
- [x] The four out-of-scope checks confirmed absent
- [x] Visual verification note recorded covering light, dark and RTL
- [x] `admin-dashboard-frontend-documentation/features/tenant-roles.md` and `tenant-admins.md` updated with **C-001**, **C-004**,
      **C-007**, **C-008** and the **D-004** deferral
- [x] Exactly one `TenantAdminsApiService` in the codebase (**OPEN-13**)
- [x] Tenant permission keys are typed as opaque strings, never `PermissionKey` (**R-202**)
- [x] No `X-Tenant-ID` header on any request
