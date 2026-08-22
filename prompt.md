# Codex prompt — Tenant Administration follow-up (005)

Implement the four tasks below in this Angular Platform Admin repo. Do **not** invent API behavior or UI chrome. Follow `CLAUDE.md` / `AGENTS.md`: backend contract only from in-repo `Laravel-Multitenancy-Ecommerce-Single-DB/`; design only from `/tagus`.

**Spec / context:** `specs/005-tenant-administration/` (and related tenant detail / branches work from `specs/004-tenancy-completion/`).

**Do not commit** unless explicitly asked. Prefer small, focused diffs. Update tests and i18n (`public/i18n/en.json`, `public/i18n/ar.json`) when behavior or nav labels change. Keep en/ar key sets identical.

---

## Task 1 — Retest live backend responses on implemented 005 pages

Re-verify every implemented **005 Tenant Administration** screen against **current** backend responses (not docs alone).

### Scope (pages to exercise)

| Area | Routes / surfaces |
|---|---|
| Tenant roles | list, create, edit, detail under `/tenant-roles` |
| Tenant admins | list, create, edit, detail under `/tenant-admins` |
| Tenant detail | Admins tab (and any Roles entry you add in Task 4) |

### What to do

1. Open the Laravel module route files, resources, and form requests for tenant-roles / tenant-admins / tenant-permissions under `Laravel-Multitenancy-Ecommerce-Single-DB/` and confirm paths, verbs, and response field names.
2. Hit the real endpoints (or inspect network while using the UI) and compare payloads to what each page binds/renders.
3. Fix mismatches: wrong field names, missing columns, chips/labels for enums (`permission_type` int on read / string on write), pagination shape (`data.data` + `pagination`), empty/loading/error/not-found states, 422 field mapping, 404 vs 403 handling.
4. Ensure list vs detail field rules still hold (e.g. admin list omits phone/username/sign-in history; detail shows them — see 005 non-negotiables C-001…C-008).
5. Confirm UI presents the data clearly (readable columns, status chips, tenant name via lookup where needed, permission matrix, etc.) in light/dark and LTR/RTL where practical.

### Done when

- Every 005 page correctly maps the **current** API shape with no invented fields.
- Visual representation is coherent and Tagus-consistent; broken or blank bindings are fixed.
- Specs/unit tests updated if contracts or view models change.

---

## Task 2 — Clean code: maintainable, DRY, shared components

Review the tenant-admins / tenant-roles / tenant-detail-tab code and harden it for maintainability.

### Goals

- Apply clean-code principles: small focused components, clear naming, signals for UI state, RxJS only at the HTTP boundary.
- Remove duplicated list/table/filter/action logic between:
  - global sidebar list pages (`tenant-branch-list`, `tenant-admin-list`, …)
  - tenant-detail tabs (`tenant-branches-tab`, `tenant-admins-tab`, …)
- Prefer **reusable shared building blocks** already in `@shared/components` (data-table, filter-bar, empty/error/loading, status-chip, action-button, permission-matrix, etc.). Extract shared view helpers / column defs / row-action menus into shared modules or feature-level list-view factories rather than copy-paste templates.
- Keep feature API services as the only HTTP layer (`CrudApiService`); components must not call `HttpClient` directly.
- Do not hand-edit generated enums / `permission-keys.ts`.
- No drive-by refactors outside tenancy / tenant-administration surfaces.

### Done when

- Duplication between global lists and tenant-scoped tabs is eliminated or clearly shared.
- Code is easier to read; dead code and one-off parallel implementations are gone.
- Existing tests still pass; add/adjust tests for extracted shared helpers.

---

## Task 3 — Tenant detail lists must mirror sidebar lists (scoped to that tenant)

On **tenant detail**, the embedded lists must match the **sidebar** feature list pages for table columns, row **id**, filters, sorting, pagination, row actions, and create CTAs — but **locked to the current tenant**.

### Branches tab

- Match `tenant-branch-list` (sidebar `/tenant-branches`): same columns (including id), same filters (search, active, etc.), same row actions, same empty/loading/error behavior.
- Always scope requests to the tenant being viewed (`tenantId` fixed from route / parent tenant).
- **Do not show** a “filter by tenant” / tenant picker control on this tab.

### Admins tab

- Match `tenant-admin-list` (sidebar `/tenant-admins`): same columns (including id), same filters (search, role, isActive, blocked, deletedByUser, etc.), same row actions (view/edit/deactivate/restore/delete as permitted), same states.
- Always scope to the current tenant.
- **Do not show** a tenant-id / tenant filter control.

### Implementation guidance

- Prefer reusing the same list-view / filter-bar config as the global pages with a `scopedTenantId` (or equivalent) input that:
  - forces `tenantId` in API queries
  - hides the tenant filter UI
  - pre-fills create navigation with that tenant (e.g. query `tenantId=`)
- Avoid a stripped-down “preview” table that omits id, filters, or actions.

### Done when

- Side-by-side, tenant-detail Branches/Admins tabs look and behave like the sidebar lists minus the tenant filter.
- Creating/editing from the tab still lands on the correct feature routes with tenant preselected.
- Permission gates (`*appHasPermission`) match the global lists.

---

## Task 4 — Sidebar navigation adjustments

### Required nav changes (`src/app/layout/navigation/nav.config.ts` + i18n)

1. **Remove** the top-level **Tenant Administration** dropdown (`nav.tenantAdministration` group) entirely.
2. Under the existing **Tenancy** dropdown (`nav.tenancy`), **add** a **Tenant Admins** child linking to `/tenant-admins`, gated by `TENANT_ADMIN_PERMISSIONS.show` (same icon/label pattern as today).
3. **Tenant Roles must not appear in the sidebar.** Access only from inside **tenant detail** (new tab, section, or in-page entry — follow Tagus tab patterns already used for Branches/Admins).
   - From that tenant-detail entry, roles list/create/edit must be scoped to that tenant (no free-floating “pick any tenant” UX required for entry; URL may still carry `tenantId` for deep links).
   - Keep `/tenant-roles` routes working for deep links / form redirects, but remove them from `NAV_ITEMS`.
4. Clean up unused i18n keys only if nothing else references them; add any new tenant-detail “Roles” tab labels in en + ar.

### Done when

- Sidebar: Tenancy → Tenants, Branches, Tenant Admins (no Tenant Administration group; no Tenant Roles item).
- Tenant Roles reachable only via tenant detail (plus direct URL if needed).
- Nav permission filtering still works; nav tests / smoke checks updated if present.

---

## Suggested implementation order

1. Task 4 (nav + tenant-detail Roles entry) — unlocks correct IA.
2. Task 3 (parity of Branches/Admins tabs with global lists).
3. Task 1 (live API/UI retest and data-binding fixes on 005 pages).
4. Task 2 (dedupe / clean-up once parity is in place so you refactor the final shape, not temporary stubs).

---

## Verification checklist

- [ ] Live responses for tenant-roles and tenant-admins match UI bindings on list/form/detail.
- [ ] Tenant detail Branches tab ≡ sidebar branches list (minus tenant filter), including id + filters + actions.
- [ ] Tenant detail Admins tab ≡ sidebar tenant-admins list (minus tenant filter), including id + filters + actions.
- [ ] Sidebar has no “Tenant Administration” group; Tenant Admins under Tenancy; Tenant Roles not in sidebar.
- [ ] Tenant Roles accessible from tenant detail only (scoped to that tenant).
- [ ] Duplication reduced via shared list/filter/action building blocks.
- [ ] Unit/component tests updated; `ng test` for touched specs green.
- [ ] No `X-Tenant-ID` header; `tenant_id` / `tenantId` only where the admin-api contract allows.
- [ ] Tagus-only visuals; generated permission keys / enums untouched by hand.
