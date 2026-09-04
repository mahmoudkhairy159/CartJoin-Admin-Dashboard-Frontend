# Quickstart: Validating Tenancy — Tenants

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Contract**: [contracts/tenants-api.md](./contracts/tenants-api.md)

How to prove this feature works. Field shapes live in [data-model.md](./data-model.md); this file is the run guide.

## Prerequisites

- The backend running and reachable at the configured `/api/admin/v1` base.
- A platform administrator account whose role grants `tenants.show`, `tenants.create`, `tenants.update`,
  `tenants.destroy`, `tenants.export`, `tenants.import`.
- A second account granted **only** `tenants.show`, for the gating checks.
- At least 12 tenants, so paging is exercised — a page of 10 plus a second page.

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

All three must pass before merge. The third should be a no-op for this feature (**R-009**) — if it reports drift,
the backend changed and the enums need regenerating before continuing.

Single spec file while iterating:

```bash
ng test --filter tenants-api.service
```

## Manual validation

Start the dev server only when you need to look at the screens:

```bash
ng serve
```

### 1. List, filters, and URL round-trip — *User Story 1*

Open **Tenancy → Tenants**.

- One page of rows appears, each showing logo-or-initials, name, code, type chip, active chip, user count and
  creation date.
- **No phone or email column is present** — expected, not a bug (**R-001**).
- Type a search term. The list re-queries and `?search=` appears in the address bar.
- Search for a tenant by an email address. It matches, even though email is not a visible column.
- Add a type and an active filter. All three appear in the address. Reload — all three survive.
- Go to page 2, then change a filter. The view returns to page 1.
- Filter to something that matches nothing. The "no matches, clear filters" state appears — not the
  "create your first tenant" state.
- Hand-edit the address to `?page=99`. The view recovers to a valid page.
- Stop the backend and reload. An error state with a retry appears and you stay signed in.

### 2. Create, edit, and 422 mapping — *User Story 2*

- Create a tenant with English and Arabic names, a type, active, and a valid phone. It saves and returns to a
  list containing it.
- Create another with a phone missing its leading `+`. The error appears on the phone field **before** any request.
- Create another reusing an existing phone. The server's uniqueness message lands on the phone field, not a banner.
- Create one with the code left blank. It succeeds.
- Attempt a logo over 15,360,000 bytes. Rejected before upload. Then attempt one just under — accepted.
  *(This is the highest-risk copy-paste error in the feature: the admin avatar limit is 5,120,000.)*
- Open an existing tenant for edit. **Every field is pre-filled, including both locale names** (**R-002**).
- Confirm **no code field** is present on the edit form.
- Edit with a new logo attached. Check the network tab: the request is a `POST` to `/tenants/{id}` carrying
  `_method=PUT`, not a `PUT` (**R-003**).
- Change a field and navigate away. You are asked to confirm.

### 3. Delete — *D-002*

- Choose delete on a tenant. The confirmation names it, states the deletion is irreversible and that no safeguard
  applies to its users, branches or administrators.
- The confirm button is **disabled**. Type a near-match (add a trailing space) — still disabled.
- Type the name exactly. The button enables. Confirm: the tenant is removed and the list refreshes.

### 4. Active-state flip — *User Story 3*

- Flip an active tenant. A confirmation names it and the state it will move to.
- Dismiss it. Nothing changes and no request is sent.
- Confirm it. The row updates **only after** the response, and any open detail screen agrees.
- Verify the control is disabled while the request is in flight.

### 5. Export and import — *User Story 6*

- Apply a filter, then export. Check the request carries the same filters.
- Watch the phases: queued → processing → completed. No download is offered before completion.
- Download it.
- Filter to zero matches and export. A message appears and **no polling starts** (watch the network tab —
  there should be no repeated status calls).
- Start an export and navigate away mid-poll. Polling stops immediately.
- Import a `.txt` file. Rejected locally, no request sent.
- Run a dry-run validation, then a real import. The real import reports "processing in the background" and shows
  no progress bar.

### 6. Permission gating — *User Story 7*

Sign in as the view-only account.

- The list and detail screens work.
- Create, edit, delete, state-flip, export and import controls are **all absent**.
- Visit `/tenants/new` directly. You are refused and **remain signed in**.

### 7. Appearance and direction — *FR-058*

For the list, detail and form:

- Light and dark.
- LTR and RTL — in RTL, confirm the detail screen's phone number still reads left-to-right.
- Desktop and narrow. Under 768px the list becomes stacked cards.

## Out of scope — should NOT be present

These are deferred under **D-001**. Their absence is a requirement (FR-035, FR-036), so check for it:

- No trading-hours editor anywhere.
- No owners editor anywhere.
- No trading-hours or owners panel, section, or link on the tenant detail screen.
- No request to `/tenants/update-working-hours/{id}` or `/tenants/update-owners/{id}`.

## Definition of done

- [ ] `npm test`, `npm run build`, `npm run gen:types:check` all pass
- [ ] All seven manual sections above verified
- [ ] The four out-of-scope checks confirmed absent
- [ ] Visual verification note recorded covering light, dark and RTL
- [ ] `admin-dashboard-frontend-documentation/features/tenants.md` updated to reflect **R-001**, **R-002** and the **D-001** deferral
- [ ] No `X-Tenant-ID` header on any request from this feature
