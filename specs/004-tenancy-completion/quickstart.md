# Quickstart: Validating Tenancy — Branches, Trading Hours & Owners

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Contract**: [contracts/tenant-branches-api.md](./contracts/tenant-branches-api.md)

Field shapes live in [data-model.md](./data-model.md); this file is the run guide.

## Prerequisites

- Backend running and reachable at the configured `/api/admin/v1` base.
- An operator whose role grants `tenant-branches.{show,create,update,destroy,export,import}`, plus
  `tenants.update` and `tenant-admins.show`.
- A second account granted **only** `tenant-branches.show`, for the gating checks.
- A third granted `tenants.update` but **not** `tenant-admins.show`, to prove the owners editor's
  cannot-populate state.
- At least 12 branches spread across **at least three different tenants**, so the owning-tenant column and
  paging are both exercised.
- One tenant with several administrators, and one with none.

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

All three must pass before merge. The third should be a no-op — drift means the backend changed.

While iterating:

```bash
ng test --filter tenant-branches-api.service
```

## Manual validation

```bash
ng serve
```

### 1. Cross-tenant list — *User Story 1*

Open **Tenancy → Branches**.

- **Every row shows its owning tenant** with logo and name. This is the single most important check in the
  feature (SC-001).
- Search by name. The list re-queries and `?search=` appears in the address.
- Filter by owning tenant. The picker is a **searchable remote autocomplete**, not a static dropdown, and
  `?tenantId=` appears in the address.
- Combine both, reload — both survive.
- Go to page 2, change a filter — the view returns to page 1.
- **Confirm no created-by, updated-by or date-range control exists.** The platform accepts those three
  parameters and silently ignores them, so shipping the controls would mislead (**B-004**).
- **Confirm no phone, email or timestamp column exists** (**B-001**).
- Search for a branch by its phone number — it matches, even though phone is never displayed. Expected.
- Hand-edit the address to `?page=99` — the view recovers.
- Stop the backend and reload — error state with retry, still signed in.

### 2. Branch create and edit — *User Story 2*

- Create a branch: pick a tenant, enter both locale names, a street address and coordinates. It saves.
- **Confirm the phone and email fields carry a visible note** that the platform does not return these values
  once saved (FR-028).
- Create a second branch under a **different** tenant with the **same name** — must succeed.
- Create a third under the **same** tenant with that name — must fail, on that locale's name field.
- Enter latitude `90` and longitude `180` — accepted (inclusive bounds). Enter `90.1` — rejected before submit.
- Open a branch for edit. **Confirm no tenant selector is present**, and the current tenant shows as read-only.
- Change a field, navigate away — asked to confirm.
- Delete a branch behind its confirmation.

### 3. Branches tab — *User Story 3*

- Open a tenant's detail screen. Confirm it now has tabs.
- **Open the network tab, then select the Branches tab.** The branch request should fire only *now*, not when
  the tenant screen first loaded (Principle IV).
- Only that tenant's branches are listed. **No owning-tenant column** — it would be the same value on every row.
- Use the tab's add action — the create form opens with the tenant pre-selected and fixed.
- Open a tenant with no branches — the "add the first branch" state appears, not "no matches".

### 4. Trading hours — *User Story 4*

- Open a configured tenant. Confirm the replace-all notice appears and current values are pre-filled in
  `WeekDay` order. If the API omits a weekday, it appears closed.
- Open a never-configured tenant. Confirm an explanatory state and all seven days closed (SC-008).
- Mark a day open but add no time range — saving is blocked. *(The platform will not catch this — **B-002**.)*
- Enter a range whose start is not before its end — blocked before submit.
- Mark a day closed — its ranges clear and hide.
- Save a valid week. **Check the request carries all seven days**, not only the ones you touched.
- Confirm an explicit confirmation is required on save (FR-040).
- Re-open the editor — the saved schedule is pre-filled from tenant show (corrected **D-003**).

### 5. Owners — *User Story 5*

- Open the editor for a tenant with owners. Confirm each current owner is pre-selected and identifiable by
  name and email, and the replace-all notice is shown.
- Remove the final owner and save after confirmation. Confirm the request carries `owner_ids: []`
  (corrected **B-003**).
- Select two administrators and save behind its confirmation.
- Re-open and confirm the resulting set is loaded from tenant show (FR-046).
- Open a zero-owner tenant — the explicit zero-owner state appears, not a spinner or blank control.
- Open the editor for a zero-owner tenant with no administrators — the zero-owner and no-candidate states
  explain why no addition is possible.
- **Sign in as the account without `tenant-admins.show`** — current embedded owners stay visible/removable,
  while the add-candidate control is unavailable with an explanation (**R-103**).

### 6. Export and import — *User Story 6*

- Apply a filter, export — the request carries the same filters.
- Watch queued → processing → completed, then download.
- Filter to zero matches and export — a message appears and **no polling starts**.
- Start an export, navigate away mid-poll — polling stops immediately.
- Import a `.txt` file — rejected locally, no request sent.
- Run a dry-run validation, then a real import.

### 7. Permission gating — *User Story 7*

Sign in as the `tenant-branches.show`-only account.

- List and detail work; create, edit, delete, export and import controls are **absent**.
- The trading-hours and owners editors are unreachable.
- Visit `/tenant-branches/new` directly — refused, still signed in.

### 8. Appearance and direction — *FR-056*

Branch list, detail, form, the Branches tab, the working-hours editor and the owners editor:

- Light and dark.
- LTR and RTL.
- Desktop and narrow — under 768px lists become stacked cards.

### 9. Regression — features 002 and 003

The `filter-bar` change touches every existing list.

- Open **Roles**, **Admins** and **Tenants**. Confirm every existing filter still renders and still filters.
- This is what the extended `filter-bar` spec guards; verify it by hand once anyway.

## Definition of done

- [x] `npm test`, `npm run build`, `npm run gen:types:check` pass
- [x] All nine sections above verified (code + automated tests; interactive §8 theme/RTL noted in visual-verification.md)
- [x] Visual verification note recorded covering light, dark and RTL — see [visual-verification.md](./visual-verification.md)
- [x] `admin-dashboard-frontend-documentation/features/tenant-branches.md` updated with **B-001** and **B-004**
- [x] `admin-dashboard-frontend-documentation/features/tenants.md` updated with corrected D-003 prefill and zero-owner behavior
- [x] The minimal `TenantAdminsApiService` carries a comment pointing at **OPEN-13**
- [x] No `X-Tenant-ID` header on any request
