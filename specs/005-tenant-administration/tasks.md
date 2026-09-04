---

description: "Task list for Tenant Administration — Roles & Tenant Admins"
---

# Tasks: Tenant Administration — Roles & Tenant Admins

**Input**: Design documents from `/specs/005-tenant-administration/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/tenant-administration-api.md](./contracts/tenant-administration-api.md), [quickstart.md](./quickstart.md)

**Tests**: **REQUIRED.** Constitution Principle II mandates coverage at the lowest layer that proves each behaviour, and **SC-013** names the suites. Test tasks precede their implementation and must fail first.

**Organization**: Grouped by user story so each is independently implementable and testable.

## ⛔ Hard prerequisite

**Feature 004 must be merged before Phase 1 starts.** Three things this feature builds on come from it (**R-208**):

- the `filter-bar` `{ kind: 'entity' }` variant — needed by four filters here
- the tenant-detail tab shell — the Admins tab slots into it
- the read-only `TenantAdminsApiService` — this feature **extends** it (**OPEN-13**)

Starting early means building all three twice.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1–US6 (US7 is deferred — see below)
- File paths are exact and relative to the repository root

## Non-negotiables carried from Phase 0

- **C-001** — The admin **list** omits phone, username, sign-in history and timestamps. The **detail** has them all. Never render them as list columns.
- **C-002 / R-207** — `role_id` must belong to the submitted `tenant_id`. The role picker is scoped, and changing the tenant clears the role.
- **C-003** — Admin email/phone/username are unique **per tenant**. Never reproduce that rule client-side.
- **C-004** — Role names are unique **globally per locale**, not per tenant. Surface the refusal; do not explain it away.
- **C-005** — `permission_type` is a word on write (`all`/`custom`), an int on read (`1`/`2`).
- **C-007 / R-203** — Roles carry **no** tenant reference at all. The list requires a tenant selection instead.
- **C-008** — Deactivate is gated on **delete**; restore on **edit**. Match the platform, however odd.
- **R-201** — Sorting works, on `id`/`created_at`/`updated_at` only, direction defaulting to `desc`.
- **R-202** — Tenant permission keys are **not** `PermissionKey`. Opaque strings.
- **D-004** — No export or import for tenant admins. The dispatch routes exist; the retrieval routes do not.

## Scope note — deferred story

**User Story 7 (export/import)** is deferred under **D-004** and has **no tasks**. Its absence is a requirement (FR-018a), verified by T060.

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 [P] Create `src/app/domain/models/tenant-role.model.ts` with `TenantRoleListItem`, `TenantRole` and `TenantRoleTranslation` per [data-model.md](./data-model.md). Neither type may declare `tenant` or `tenant_id` — the platform emits neither (**C-007**).
- [X] T002 [P] **Extend** `src/app/domain/models/tenant-admin.model.ts` (created minimally by feature 004) with `TenantAdminListItem`, `TenantAdmin` and `TenantAdminAddress`. `TenantAdminListItem` MUST omit `username`, `phone`, the verification and sign-in-history fields and both timestamps (**C-001**); `TenantAdmin` MUST include them. Keep the existing `TenantAdminOption` export so feature 004's owners editor keeps compiling.
- [X] T003 [P] Create `src/app/features/tenant-roles/models/tenant-permission.model.ts` declaring `TenantPermissionKey = string` and `TenantPermissionGroup`. Add a file-header comment stating this is a **different catalogue** from `@core/authorization/permission-keys` and must never be conflated with it (**R-202**).
- [X] T004 [P] Create `src/app/features/tenant-roles/tenant-roles.permissions.ts` exporting `TENANT_ROLE_PERMISSIONS` with `show`, `create`, `update`, `destroy`, typed `as const satisfies Record<string, PermissionKey>`. No export key — the platform has none (FR-018).
- [X] T005 [P] Create `src/app/features/tenant-admins/tenant-admins.permissions.ts` exporting `TENANT_ADMIN_PERMISSIONS` with `show`, `create`, `update`, `destroy` only. **Deliberately omit `export` and `import`** — this omission is how FR-018a is enforced (**D-004**).
- [X] T006 [P] Create `src/app/features/tenant-roles/models/tenant-role-filters.model.ts` (`search`, `tenantId`) and `src/app/features/tenant-roles/models/tenant-role-payload.model.ts` (create carries `tenant_id`; update does not, per **C-006**).
- [X] T007 [P] Create `src/app/features/tenant-admins/models/tenant-admin-filters.model.ts` with all six filters (`search`, `tenantId`, `roleId`, `isActive`, `blocked`, `deletedByUser`) and `src/app/features/tenant-admins/models/tenant-admin-payload.model.ts` with create and update payloads (password required vs optional).
- [X] T008 [P] Add `TENANT_ADMIN_AVATAR_MAX_BYTES = 15_360_000` and its accepted mime list to `src/app/shared/validators/tenant.validators.ts`, reusing the existing tenant-logo constant rather than redeclaring a literal.

**Checkpoint**: Types and constants compile.

---

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T009 Write `src/app/shared/utils/tenant-lookup.spec.ts`: the lookup issues **exactly one** request per session regardless of how many times `nameFor`/`imageFor` are called; an unknown id returns `undefined` rather than throwing; the cache is not shared across sessions. Tests MUST fail.
- [X] T010 Implement `src/app/shared/utils/tenant-lookup.ts` — a session-cached projection of the tenant dropdown exposing `nameFor(id)` and `imageFor(id)` (**R-203**). This is what lets administrator rows show a tenant name without a request per row (**SC-011**). T009 must now pass.
- [X] T011 Write `src/app/features/tenant-roles/services/tenant-roles-api.service.spec.ts` asserting paths and verbs against [contracts/tenant-administration-api.md](./contracts/tenant-administration-api.md): `tenant_id` present on create and **absent** on update (**C-006**); `permission_type` sent as `'all'`/`'custom'` and parsed from `1`/`2` (**C-005**); `permissions` omitted when the type is `all`; `search`/`tenantId` serialize camelCase; `sortBy` restricted to `id`/`created_at`/`updated_at` (**R-201**); **no export method exists**. Tests MUST fail.
- [X] T012 Implement `src/app/features/tenant-roles/services/tenant-roles-api.service.ts` extending `CrudApiService<TenantRole, number, TenantRoleListItem>` with `super(api, 'tenant-roles')`, converting `permission_type` on both boundaries and stripping `tenant_id` on update. Do **not** wire `/tenant-roles/all` — it accepts no tenant filter and cannot scope the role picker (**C-002**). T011 must now pass.
- [X] T013 [P] Create `src/app/features/tenant-roles/services/tenant-permissions-api.service.ts` and its spec, cloning `src/app/features/roles/services/permissions-api.service.ts` against `/tenant-permissions`, typed with `TenantPermissionKey`. Cache the catalogue for the session (FR-015).
- [X] T014 **Extend** `src/app/features/tenant-admins/services/tenant-admins-api.service.ts` — created read-only by feature 004 — to extend `CrudApiService<TenantAdmin, number, TenantAdminListItem>` and add `list`, `show`, `create`, `update`, `destroy`, `listDropdown`, `deactivate` and `restoreAccount`. **Do not create a second service** (**OPEN-13**). Keep `listByTenant()` and its feature-004 spec assertion passing. Add **no** export or import methods (**D-004**).
- [X] T015 Extend `src/app/features/tenant-admins/services/tenant-admins-api.service.spec.ts` with the new surface: `deactivate` POSTs to `{id}/deactivate` and `restoreAccount` to `{id}/restore-account`; an image-bearing create/update submits as a file upload; all six filters and the sort params serialize; **no export or import method exists** (**D-004** guard); the existing `listByTenant` assertion still passes. Write these before T014 where practical.
- [X] T016 [P] Create `src/app/features/tenant-roles/tenant-roles.routes.ts` and `src/app/features/tenant-admins/tenant-admins.routes.ts` using `createCrudRoutes` with their respective namespaces and permission constants.
- [X] T017 Register both routes in `src/app/app.routes.ts` under the dashboard layout, each guarded by `permissionGuard` with its `show` permission plus `title`/`breadcrumb` keys.
- [X] T018 Add a **Tenant Administration** group to `src/app/layout/navigation/nav.config.ts` containing **Tenant Roles** and **Tenant Admins** children, each gated on its own `show` permission, placed after the Tenancy group.
- [X] T019 [P] Add `tenantRoles` and `tenantAdmins` subtrees plus `nav.tenantAdministration` to `public/i18n/en.json` and `public/i18n/ar.json`, covering `title`, `list.*` (including the roles list's "choose a tenant" prompt), `detail.*`, `form.*`, `filters.*`, `actions.*`, `delete.*`, `states.*` and the lifecycle action labels. Both files MUST have identical key sets.

**Checkpoint**: Both routes resolve and are permission-guarded; the tenant lookup and both services work. Screens are shells.

---

## Phase 3: User Story 1 — Manage tenant roles (Priority: P1) 🎯 MVP

**Goal**: An operator can create, view, edit and delete a tenant's staff roles, with permissions chosen from the tenant catalogue.

**Independent Test**: Select a tenant, create a role granting a custom subset, edit it to grant everything, view it, delete an unused one. Delivers value with the admin screens absent — and is their prerequisite.

### Tests for User Story 1 ⚠️

- [X] T020 [P] [US1] Write `src/app/features/tenant-roles/pages/tenant-role-list/tenant-role-list.component.spec.ts` covering: **no rows render until a tenant is selected, and a "choose a tenant" prompt is shown instead** (**R-203** guard); the selected tenant is named in the screen header; the selection round-trips through the URL; the five states; sorting offered on exactly `id`/`created_at`/`updated_at` and **no other header sortable** (**R-201** guard). Tests MUST fail.
- [X] T021 [P] [US1] Write `src/app/features/tenant-roles/pages/tenant-role-form/tenant-role-form.component.spec.ts` covering: tenant selector required on create and **absent** on edit (**C-006**); "grant everything" hiding the picker and submitting no selection; "custom" requiring a non-empty selection; a duplicate-name 422 mapping onto the right locale field (**C-004**); permission keys passed through untouched and never parsed (**R-202**); the edit form pre-filled from `translations`; unsaved-changes reporting. Tests MUST fail.
- [X] T022 [P] [US1] Write `src/app/features/tenant-roles/pages/tenant-role-detail/tenant-role-detail.component.spec.ts` covering: name, description, grant type, granted permissions and admin count rendered; **no owning-tenant field rendered**, since the platform supplies none (**C-007**); a 404 rendering not-found without signing out. Tests MUST fail.

### Implementation for User Story 1

- [X] T023 [P] [US1] Create `src/app/features/tenant-roles/pages/tenant-role-list/tenant-role-list-view.ts` projecting columns and row actions: name, description, grant-type chip, `admins_count`. No owning-tenant column — the whole list is scoped to one tenant.
- [X] T024 [US1] Implement `src/app/features/tenant-roles/pages/tenant-role-list/tenant-role-list.component.ts` using `ListPageController`, `filter-bar` (tenant as `kind: 'entity'`, sourced from `TenantsApiService.listDropdown`) and `data-table`. Render the choose-a-tenant prompt until a tenant is selected, and the tenant's name in the header once it is. Wire sorting on the three allowed columns. `changeDetection: OnPush`. T020 must now pass.
- [X] T025 [US1] Implement `src/app/features/tenant-roles/pages/tenant-role-form/tenant-role-form.component.ts` serving create and edit, using `translatable-input` for name and description, `entity-select` for the owning tenant (create only), a grant-type control, and the existing `permission-matrix` fed by `TenantPermissionsApiService` (**R-205**). `changeDetection: OnPush`. T021 must now pass.
- [X] T026 [US1] Implement `src/app/features/tenant-roles/pages/tenant-role-detail/tenant-role-detail.component.ts` using `entity-card`, `status-chip` and `not-found-state`, rendering granted permissions read-only via the same matrix. T022 must now pass.
- [X] T027 [US1] Wire role deletion behind a `confirm-dialog` whose copy states how many administrators currently hold the role (FR-017).

**Checkpoint**: Tenant roles are fully manageable. **MVP**, and the prerequisite for US3.

---

## Phase 4: User Story 2 — Browse tenant administrators (Priority: P1)

**Goal**: An operator can browse, filter and sort every tenant's staff, with each row's owning tenant named, and open any administrator's full profile.

**Independent Test**: Browse the list, apply each of the six filters, sort, reload to confirm persistence, page, and open a detail screen.

### Tests for User Story 2 ⚠️

- [X] T028 [P] [US2] Write `src/app/features/tenant-admins/pages/tenant-admin-list/tenant-admin-list.component.spec.ts` covering: the five states; **every row rendering its owning tenant name**, with **exactly one lookup request regardless of row count** (**SC-011** / **R-203** guard); all six filters round-tripping through the URL with a page reset; the role filter's options scoping to the filtered tenant and, when unfiltered, spanning tenants with tenant labels; **no phone, username, sign-in-history or timestamp column** (**C-001** guard); **no export or import control** (**D-004** guard); sorting limited to the three allowed columns. Tests MUST fail.
- [X] T029 [P] [US2] Write `src/app/features/tenant-admins/pages/tenant-admin-detail/tenant-admin-detail.component.spec.ts` covering: phone, username, address, verification state and sign-in history all rendered from the detail payload; the owning tenant named from the lookup; a 404 rendering not-found without signing out. Tests MUST fail.

### Implementation for User Story 2

- [X] T030 [P] [US2] Create `src/app/features/tenant-admins/pages/tenant-admin-list/tenant-admin-list-view.ts` projecting: avatar-or-initials via `user-info`, name, email, role, **owning tenant** (resolved through `tenant-lookup`), active chip and blocked chip. No phone, username, history or timestamp column.
- [X] T031 [US2] Implement `src/app/features/tenant-admins/pages/tenant-admin-list/tenant-admin-list.component.ts` using `ListPageController`, `filter-bar` (tenant and role both `kind: 'entity'`; the role source filtered by the selected tenant), `data-table` and sorting on the three allowed columns. `changeDetection: OnPush`. T028 must now pass.
- [X] T032 [US2] Implement `src/app/features/tenant-admins/pages/tenant-admin-detail/tenant-admin-detail.component.ts` using `entity-card`, `status-chip`, `user-info` and `not-found-state`, rendering the full record plus the looked-up tenant name. Render phone inside `<bdi dir="ltr">`. T029 must now pass.

**Checkpoint**: The cross-tenant staff list and profiles work. With US1 this is a shippable read slice.

---

## Phase 5: User Story 3 — Create and maintain a tenant administrator (Priority: P1)

**Goal**: An operator can create and edit tenant staff, with the role always correlated to the chosen tenant.

**Independent Test**: Create under tenant A with one of A's roles; confirm B's roles are never offered while A is chosen; reuse A's email under B (succeeds); reuse it under A (fails onto the email field).

### Tests for User Story 3 ⚠️

- [X] T033 [P] [US3] Write `src/app/features/tenant-admins/pages/tenant-admin-form/tenant-admin-form.component.spec.ts` covering: the role selector unavailable with an explanatory message until a tenant is chosen; offering **only** the chosen tenant's roles; **clearing the role when the tenant changes** (**SC-002** guard — the single most important assertion in this story); a chosen tenant with no roles showing a create-one-first message; password required on create and optional on edit, with the policy applied only when supplied; birth date rejected unless before today; avatar preflight at 15,360,000 bytes and accepted just below; `address.address` becoming required once any address field is filled; per-tenant uniqueness 422s mapping onto `email`, `phone` and `username` and **not** reproduced client-side (**C-003**); unsaved-changes reporting. Tests MUST fail.

### Implementation for User Story 3

- [X] T034 [P] [US3] Create `src/app/features/tenant-admins/pages/tenant-admin-form/tenant-admin-form-payload.ts` mapping the form model to create and update payloads, emitting `is_active`/`blocked` as `0|1` and omitting `password` on edit when blank.
- [X] T035 [US3] Implement `src/app/features/tenant-admins/pages/tenant-admin-form/tenant-admin-form.component.ts` serving create and edit, using `entity-select` for tenant and role (role sourced from the **paginated** roles list filtered by tenant — **C-002**, **R-207**), `avatar-field` bound to `TENANT_ADMIN_AVATAR_MAX_BYTES`, `password-field` with the existing policy validator, an address sub-group, and `form-errors` + `focus-first-invalid`. Clear the role whenever the tenant changes. `changeDetection: OnPush`. T033 must now pass.

**Checkpoint**: Full tenant-staff CRUD.

---

## Phase 6: User Story 6 — Permission-aware navigation and actions (Priority: P1)

**Goal**: An operator is never shown a control their grant would refuse.

**Independent Test**: Sign in view-only and confirm no mutating control is reachable; sign in fully privileged and confirm every control appears.

### Tests for User Story 6 ⚠️

- [X] T036 [P] [US6] Extend both list specs with gating coverage: with only the `show` permission, create/edit/delete/deactivate/restore controls are all absent; each permission granted individually reveals only its own control.
- [X] T037 [P] [US6] Extend both detail specs with the same per-permission gating coverage.
- [X] T038 [P] [US6] Create `src/app/features/tenant-roles/tenant-roles.routes.spec.ts` and `src/app/features/tenant-admins/tenant-admins.routes.spec.ts` asserting every route carries `permissionGuard` with the correct key and that both form routes carry `unsavedChangesGuard`.
- [ ] T039 [P] [US6] Add a spec asserting that an operator **without** `tenant-roles.show` can still load the permission catalogue and use the role picker on the administrator form, because the catalogue is authentication-gated only (**C-009**, Story 6 scenario 3).

> **Blocked by the verified backend contract:** `TenantRoleController` applies
> `permission:tenant-roles.show` to both scoped `index` and unpaginated
> `getAllWithoutPagination`. The authentication-only `/tenant-permissions` catalogue remains
> available, but it contains permission keys—not assignable role entities—so it cannot populate
> the administrator role selector. The UI reports the role-list failure instead of bypassing the
> backend authorization rule. See F005-OPEN-19.

### Implementation for User Story 6

- [ ] T040 [US6] Audit every control across both lists, both details and both forms for an `*appHasPermission` gate using a key from the two permission constants. Verify the Tenant Administration nav group hides when the operator holds neither `show` permission, and that a direct visit to either `new` route without the matching `create` permission is refused **without** ending the session. T036–T039 must now pass.

> The control/nav/route audit passes, but this task remains open because its explicit T039 exit
> condition is blocked by F005-OPEN-19.

**Checkpoint**: Safe to expose to operators with partial grants.

---

## Phase 7: User Story 4 — Deactivate, restore and delete (Priority: P2)

**Goal**: An operator can manage a tenant administrator's lifecycle.

**Independent Test**: Deactivate an administrator; restore a self-deleted account; delete one behind a confirmation; confirm an edit-but-not-delete operator can restore but not deactivate.

### Tests for User Story 4 ⚠️

- [X] T041 [P] [US4] Extend `tenant-admin-detail.component.spec.ts` with lifecycle coverage: deactivate gated on the **delete** permission and restore on the **edit** permission (**C-008** guard); restore offered **only** when the account was self-deleted; each action behind its own confirmation; a refused action retaining the previously displayed state and surfacing the message. Tests MUST fail.
- [X] T042 [P] [US4] Extend `tenant-admin-list.component.spec.ts` to assert the **restore action is not offered on any list row**, because the field it depends on is detail-only (**C-001**).

### Implementation for User Story 4

- [X] T043 [US4] Wire deactivate, restore and delete on the detail screen through `confirm-dialog`, each gated on the permission the platform actually uses. Add a comment at the deactivate and restore call sites recording that the delete/edit split is the platform's, not a mistake (**C-008**). T041–T042 must now pass.
- [X] T044 [US4] Wire delete on the list row behind its confirmation, refreshing the list on success. Offer neither deactivate nor restore from a row.

**Checkpoint**: Staff lifecycle complete.

---

## Phase 8: User Story 5 — A tenant's staff, from the tenant (Priority: P2)

**Goal**: The tenant detail screen gains an Admins tab beside the Overview and Branches tabs feature 004 built.

**Independent Test**: Open a tenant with several administrators, confirm the tab lists only its own, and use the add action to create one pre-scoped to that tenant and role.

### Tests for User Story 5 ⚠️

- [X] T045 [P] [US5] Write `src/app/features/tenants/pages/tenant-detail/tabs/tenant-admins-tab/tenant-admins-tab.component.spec.ts` covering: only the viewed tenant's administrators listed; **no owning-tenant column** (FR-043); **no request until the tab is selected** (Principle IV); the empty state offering to add the first administrator; the add action pre-scoping both tenant **and** the role selector; the tab absent without `tenant-admins.show`. Tests MUST fail.

### Implementation for User Story 5

- [X] T046 [US5] Implement `src/app/features/tenants/pages/tenant-detail/tabs/tenant-admins-tab/tenant-admins-tab.component.ts` calling `TenantAdminsApiService.listByTenant()`, deferring its first fetch until selected, and gating on `tenant-admins.show`. `changeDetection: OnPush`. T045 must now pass.
- [X] T047 [US5] Register the Admins tab in the tenant detail tab list built by feature 004, beside Overview and Branches, without disturbing either.
- [X] T048 [US5] Wire the tab's add action to open the administrator create form with the tenant pre-selected and fixed and the role selector already scoped to it (FR-045).

**Checkpoint**: All in-scope user stories complete.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T049 [P] Verify every user-visible string resolves from `public/i18n/{en,ar}.json`, that both files have identical key sets, and that no raw translation key from the tenant permission catalogue is ever rendered to the operator (FR-014, FR-053, SC-009).
- [X] T050 [P] Visual verification of both lists, both details, both forms and the Admins tab in light, dark, LTR and RTL, at desktop and narrow widths. Confirm lists become stacked cards under 768px. Record the verification note the constitution requires (FR-047, SC-010).
- [X] T051 [P] **Verify exactly one `TenantAdminsApiService` exists in the codebase** and that feature 004's `listByTenant` spec still passes unmodified (**OPEN-13**). A second service means T014 created rather than extended.
- [X] T052 [P] **Verify `TenantPermissionKey` is never imported from, or assigned to, `@core/authorization/permission-keys`** (**R-202**). Grep both feature folders; the two catalogues overlap in spelling, so the compiler cannot catch a mix-up.
- [X] T053 [P] Confirm the tenant lookup issues one request per session across every screen that uses it, and that no screen resolves a tenant name per row (**SC-011**).
- [X] T054 [P] Confirm every subscription and timer introduced by this feature has explicit teardown (FR-055, Principle IV).
- [X] T055 [P] Confirm no request from this feature carries an `X-Tenant-ID` header, and that owning-tenant scope always comes from a typed route parameter or an explicit selection — never a display label (FR-054, SC-012).
- [X] T056 [P] **Regression pass on feature 004**: open Branches, the tenant detail's Branches tab, and the working-hours and owners editors. All must still work — this feature touches the shared tab list and the tenant-admins service they depend on.
- [X] T057 [P] Update `admin-dashboard-frontend-documentation/features/tenant-roles.md` and `admin-dashboard-frontend-documentation/features/tenant-admins.md` to record **C-001**, **C-004**, **C-007**, **C-008**, the **D-004** deferral, and the **R-201** sorting correction.
- [X] T058 File the backend follow-ups: **OPEN-9** (select the admin list columns), **OPEN-10** (scope role-name uniqueness per tenant), **OPEN-11** (emit the role's tenant — the controller already loads it and discards it), **OPEN-12** (add the three missing admin export/import routes), **OPEN-16** (consider generating a tenant permission union).
- [X] T059 Raise **OPEN-15** as its own work item: sorting is supported by the platform but suppressed in feature 003's shipped `TenantsApiService` and forbidden by feature 004's FR-014 (**R-201**). Both should be revisited so the tenancy features behave consistently. **Do not change either under this spec.**
- [X] T060 Confirm the deferred scope is genuinely absent: no export or import control on the tenant-admins screens, no export control on the tenant-roles screens, and no code path able to request `/tenant-admins/export`, `/tenant-admins/import` or `/tenant-admins/import/validate` (FR-018, FR-018a, SC-014).
- [X] T061 Run `npm test`, `npm run build` and `npm run gen:types:check`. All three must pass; `gen:types:check` should be a no-op.
- [ ] T062 Walk [quickstart.md](./quickstart.md) end to end, including its section 8 regression pass, and tick its definition-of-done list.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Feature 004**: hard prerequisite for the whole feature (**R-208**).
- **Setup (Phase 1)**: no internal dependencies.
- **Foundational (Phase 2)**: depends on Phase 1. **Blocks every user story.** T009→T010, T011→T012 and T015→T014 are internally sequential.
- **US1 (Phase 3)**: depends on Phase 2. Independently valuable.
- **US2 (Phase 4)**: depends on Phase 2. Independent of US1 at the code level, though a demo is more convincing once roles exist.
- **US3 (Phase 5)**: depends on Phase 2 **and on US1's service**, because the role picker reads the paginated roles list. In a single-developer sequence, US1 lands first.
- **US6 (Phase 6)**: verification phase — run after US1–US3, re-run after US4 and US5.
- **US4 (Phase 7)**: depends on US2's detail screen.
- **US5 (Phase 8)**: depends on Phase 2 and on feature 004's tab shell.

### Parallel Opportunities

- **Phase 1**: T001–T008 all `[P]` — eight independent files.
- **Phase 2**: T013, T016 and T019 `[P]`; the three test→implement pairs are independent of each other.
- **Phase 3**: T020, T021, T022, T023 all `[P]`.
- **Phase 4**: T028, T029, T030 all `[P]`.
- **Phase 6**: T036–T039 all `[P]`.
- **Phase 7**: T041, T042 `[P]`.
- **Phase 9**: T049–T057 all `[P]`; T061 and T062 last.
- **Across stories**: once Phase 2 lands, **US1 (roles) and US2 (admin list) touch disjoint folders** and can be built in parallel by two developers. US3 then joins them.

---

## Parallel Example: Phase 1

```bash
Task: "Create src/app/domain/models/tenant-role.model.ts"
Task: "Extend src/app/domain/models/tenant-admin.model.ts"
Task: "Create src/app/features/tenant-roles/models/tenant-permission.model.ts"
Task: "Create src/app/features/tenant-roles/tenant-roles.permissions.ts"
Task: "Create src/app/features/tenant-admins/tenant-admins.permissions.ts"
Task: "Create tenant-role filters and payload models"
Task: "Create tenant-admin filters and payload models"
Task: "Add TENANT_ADMIN_AVATAR_MAX_BYTES to shared validators"
```

---

## Implementation Strategy

### MVP (User Story 1 only)

1. Phase 1 → Phase 2 → Phase 3.
2. **Stop and validate**: select a tenant, create a role with a custom permission set, edit, delete.
3. Demoable, and the prerequisite every tenant administrator needs.

### Incremental Delivery

1. Setup + Foundational → services, lookup, routes, nav.
2. **+ US1** → tenant roles → **MVP**.
3. **+ US2** → cross-tenant staff list and profiles.
4. **+ US3** → full staff CRUD with correlated tenant/role.
5. **+ US6** → verified safe for partial grants. **Releasable here.**
6. **+ US4** → lifecycle actions.
7. **+ US5** → Admins tab on tenant detail.
8. Polish.

---

## Notes

- `[P]` = different files, no dependencies on incomplete tasks.
- Verify each test fails before writing its implementation.
- **Accepted test gaps: none.** Any gap must be recorded here with reason, risk, owner and follow-up date.
- **The three highest-risk errors in this feature**: (1) typing tenant permission keys as `PermissionKey` — the catalogues overlap in spelling, so nothing catches it (T052 is the guard); (2) creating a second `TenantAdminsApiService` instead of extending feature 004's (T051); (3) letting the role selector keep a stale value when the tenant changes, producing a 422 the operator cannot act on (T033).
