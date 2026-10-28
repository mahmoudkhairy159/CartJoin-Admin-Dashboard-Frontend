---
description: 'Dependency-ordered implementation tasks for Administration — Roles & Admins'
---

# Tasks: Administration — Roles & Admins

**Input**: Design documents from `specs/002-administration-roles-admins/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: **REQUIRED, not optional.** Constitution Principle II mandates automated coverage at the
lowest layer that can prove the behavior, service tests asserting paths **and verbs** against the
backend route file, and component tests for every list and form screen. Any accepted gap must be
recorded here with reason, risk, owner, and follow-up date.

**Organization**: Grouped by user story so each is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete work)
- **[Story]**: `US1`–`US7`, mapping to the user stories in `spec.md`
- Every task names an exact file path

## Path Conventions

Single Angular application. Source at `src/app/`, translations at `public/i18n/`, feature docs at
`admin-dashboard-frontend-documentation/features/`. Path aliases: `@core/*`, `@shared/*`, `@features/*`, `@domain/*`,
`@layout/*`.

## Critical contract reminders

Violating any of these produces a silent data defect, not a visible failure. They are restated in
the tasks that depend on them.

- `permission_type` — **int on read** (`1|2`), **string on write** (`'all'|'custom'`)
- Admin **update is `PUT`**; with an image it is `POST` + `_method=PUT` multipart
- Admin update **never sends `username`**
- Export job `status` is the **name string** (`"COMPLETED"`), not the enum int
- `per_page` is snake_case; filters (`isActive`, `roleId`, `blocked`) are camelCase and numeric `1|0`
- **No sort parameter exists** on either list endpoint
- `GET /permissions` returns an **object keyed by slug**, not an array
- Never send `X-Tenant-ID`; never hand-write a permission key; never parse one

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Feature scaffolding only — the Angular project, tooling, and lint config already exist.

- [x] T001 [P] Create feature folder skeletons `src/app/features/roles/{services,models,pages}` and `src/app/features/admins/{services,models,pages}` per plan.md Project Structure
- [x] T002 [P] Add `roles`, `admins`, `table`, `filters`, and `export` translation trees as empty scaffolds in `public/i18n/en.json` and `public/i18n/ar.json` (keys filled per-story; both files must stay key-identical)
- [x] T003 Verify generated artifacts are current by running `npm run gen:types:check`; do **not** hand-edit `src/app/domain/enums/*` or `src/app/core/authorization/permission-keys.ts`
- [x] T004 [P] Confirm `RolePermissionType` (`src/app/domain/enums/role-permission-type.ts`) and the `admins.*`/`roles.*` keys in `src/app/core/authorization/permission-keys.ts` exist and are importable; record any missing key as a blocker rather than writing a literal

**Checkpoint**: Folder structure and generated-type baseline ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Contract corrections, domain models, and the shared building blocks consumed by more
than one user story.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Contract corrections (blocking everything)

- [x] T005 Write a failing spec in `src/app/core/api/crud-api.service.spec.ts` asserting `update()` issues `PUT {resourcePath}/{id}` and that a new `updateMultipart()` issues `POST {resourcePath}/{id}` with `_method=PUT` present in the `FormData` body
- [x] T006 Change `update()` from `POST` to `PUT` and add `updateMultipart(id, formData)` in `src/app/core/api/crud-api.service.ts` (research R3 — the current `POST {path}/{id}` matches no Admin route and would 405); make T005 pass
- [x] T007 [P] Extend `src/app/core/api/query-params.util.ts` coverage in `src/app/core/api/query-params.util.spec.ts` for numeric `0` (must be **sent**, not dropped as falsy) — required by `isActive=0` / `blocked=0`

### Domain models

- [x] T008 [P] Add `RoleTranslation`, `AuditActor`, and `RoleDetail extends Role` to `src/app/domain/models/role.model.ts` per data-model.md §1.2
- [x] T009 [P] Add `AdministratorListItem` (the `BaseAdminResource` subset — **no** `last_login_at`, `birth_date`, `login_attempts`, `last_failed_login_at`) to `src/app/domain/models/admin.model.ts` per data-model.md §1.3 and plan.md deviation D-1
- [x] T010 [P] Create `DropdownOption` in `src/app/domain/models/dropdown-option.model.ts`
- [x] T011 [P] Create `PermissionCatalogue`, `PermissionCatalogueGroup`, `PermissionCatalogueEntry`, and `PermissionGroupView` in `src/app/domain/models/permission-catalogue.model.ts`; `key` stays `string`, never narrowed to `PermissionKey` (research R6)
- [x] T012 [P] Create the `ExportJobStatus` string-literal union, `TERMINAL_EXPORT_STATUSES`, `ExportJobPhase`, and the dispatch/status response interfaces in `src/app/domain/models/export-job.model.ts`; add a comment stating the wire value is the enum **name**, so the int-backed generated enum cannot parse it (research R12)

### Shared list infrastructure

- [x] T013 [P] Write `src/app/shared/utils/list-query.spec.ts` covering: coercion of `page`/`per_page`, `0|1` narrowing for `isActive`/`blocked`, discarding invalid values, and omitting empty filters
- [x] T014 Implement `readListQuery(paramMap)` and `toListQueryParams(query)` in `src/app/shared/utils/list-query.ts` — the single URL↔query mapping shared by both lists (research R5); make T013 pass
- [x] T015 [P] Write `src/app/shared/components/data-table/data-table.component.spec.ts` covering column rendering, the server-side paginator emitting page/size changes, and the stacked-card layout below the `md` breakpoint
- [x] T016 Build `DataTableComponent` in `src/app/shared/components/data-table/data-table.component.ts` — MatTable + paginator driven by `Paginated<T>`, ported from Tagus `tables/data-table` (research R17). **No `MatTableDataSource` client-side paging, and no sort input** (research R1)
- [x] T017 [P] Write `src/app/shared/components/filter-bar/filter-bar.component.spec.ts` covering 300 ms search debounce, emitting on filter change, and a clear-all action
- [x] T018 Build `FilterBarComponent` in `src/app/shared/components/filter-bar/filter-bar.component.ts` emitting query changes for the host to push into the URL
- [x] T019 [P] Build `NotFoundStateComponent` in `src/app/shared/components/not-found-state/not-found-state.component.ts` — an inline 404 state matching the existing `empty-state`/`error-state` API shape (distinct from the `/not-found` route component)

### Routing

- [x] T020 Register lazy `roles` and `admins` children under the authenticated dashboard layout in `src/app/app.routes.ts` with `canMatch: [permissionGuard]` and `data.permission` / `data.title` / `data.breadcrumb`

**Checkpoint**: Contract corrections proven by tests; shared list primitives ready. User stories can begin.

---

## Phase 3: User Story 1 — Manage roles and the permissions they grant (Priority: P1) 🎯 MVP

**Goal**: List, search, create, edit, view, and delete roles, including a permission matrix over the
223 generated keys, with the platform's refusals surfaced as messages.

**Independent Test**: Sign in with role permissions; create a Custom role with a subset of keys,
create an All role, edit one, and confirm deletion is refused for the super-admin role and for a
role still assigned to administrators. Delivers value with the Admins screens absent entirely.

### Tests for User Story 1 ⚠️ Write first, confirm they fail

- [x] T021 [P] [US1] Write `src/app/features/roles/services/roles-api.service.spec.ts` asserting every path **and verb** against `Modules/Admin/routes/admin-api.php:29-37` per contracts/roles-api.md: `GET roles`, `GET roles/list-dropdown`, `GET roles/list`, `GET roles/{id}`, `POST roles`, **`PUT roles/{id}`**, `DELETE roles/{id}`
- [x] T022 [P] [US1] Extend that spec to assert a create payload carries `permission_type: 'custom'` (**string**) while a parsed list row carries `permission_type === 2` (**int**), and that an `all` payload **omits** `permissions` entirely
- [x] T023 [P] [US1] Write `src/app/features/roles/services/permissions-api.service.spec.ts` asserting `GET permissions` parses a **keyed object** into groups ordered by `sort`, falls back to the raw `key` when a label is missing, and caches for the session
- [x] T024 [P] [US1] Write `src/app/features/roles/pages/role-list/role-list.component.spec.ts` covering loading, empty, filtered-empty, error+retry, URL-driven `search`, and permission-gated create/edit/delete controls
- [x] T025 [P] [US1] Write `src/app/features/roles/pages/role-form/role-form.component.spec.ts` covering required/max-length validation, 422 mapping onto **`en.name`** specifically, Custom-requires-at-least-one-permission, All-hides-the-matrix, and the unsaved-changes guard
- [x] T026 [P] [US1] Write `src/app/shared/components/permission-matrix/permission-matrix.component.spec.ts` covering group rendering from the catalogue, select-all-in-group, unknown-key passthrough, and emitted selection as a distinct key array
- [x] T027 [P] [US1] Write `src/app/shared/components/translatable-input/translatable-input.component.spec.ts` covering per-locale controls and per-locale error display

### Implementation for User Story 1

- [x] T028 [P] [US1] Create `RoleListQuery` in `src/app/features/roles/models/role-filters.model.ts` (`page`, `per_page`, `search` — `RolesFilter` declares `search` only; no sort)
- [x] T029 [P] [US1] Create `RolePayload` and `RoleTranslationPayload` in `src/app/features/roles/models/role-payload.model.ts` per data-model.md §2.1
- [x] T030 [US1] Implement `PermissionsApiService` in `src/app/features/roles/services/permissions-api.service.ts` — `GET /permissions`, parse `Record<slug, group>`, sort by `sort`, map to `PermissionGroupView`, cache for the session; make T023 pass
- [x] T031 [US1] Implement `RolesApiService` extending `CrudApiService<Role>` in `src/app/features/roles/services/roles-api.service.ts` with `resourcePath = 'roles'`, adding `listDropdown()`, `listAll()`, and a `toRolePayload()` mapper converting the `RolePermissionType` int to `'all'|'custom'` and omitting `permissions` when All; make T021–T022 pass
- [x] T032 [P] [US1] Build `TranslatableInputComponent` in `src/app/shared/components/translatable-input/translatable-input.component.ts` binding a nested per-locale `FormGroup` (`en`/`ar`) so Laravel's dotted `en.name` 422 keys resolve via `form.get()` with **no alias table** (research R14); make T027 pass
- [x] T033 [US1] Build `PermissionMatrixComponent` in `src/app/shared/components/permission-matrix/permission-matrix.component.ts` — expansion panels per group with Tagus `ui-kit/checkbox` styling; group **from the payload's structure, never by splitting the key** (Constitution I); make T026 pass
- [x] T034 [US1] Implement `RoleListComponent` in `src/app/features/roles/pages/role-list/role-list.component.ts` using `DataTableComponent` + `FilterBarComponent`, deriving query state from `ActivatedRoute.queryParamMap`, columns name / description / permission-type chip / `admins_count` / actions; make T024 pass
- [x] T035 [US1] Add out-of-range page recovery to `role-list.component.ts` — navigate once to `last_page` when `current_page > last_page`, guarded by a flag so it cannot loop (research R5)
- [x] T036 [US1] Implement `RoleFormComponent` in `src/app/features/roles/pages/role-form/role-form.component.ts` for create and edit: nested `en`/`ar` groups, conditional description validator (valid when empty; min 6 / max 5000 when present, blank normalized to `null`), permission-type toggle, matrix shown only for Custom; make T025 pass
- [x] T037 [US1] Wire 422/403 handling in `role-form.component.ts` via `createAsyncFormSubmit().fail()` with `SKIP_FORBIDDEN_TOAST` set so a 403 shows inline instead of duplicating as a toast (research R10); treat the message-only success (no `data`) as success and navigate to the list (research R8)
- [x] T038 [US1] Implement `RoleDetailComponent` in `src/app/features/roles/pages/role-detail/role-detail.component.ts` — read-only summary; for an All role render "grants everything" rather than an empty permission list; render the not-found state on 404
- [x] T039 [US1] Add delete with `ConfirmDialogComponent` to the roles list and detail, **hiding the control entirely for `id === 1`**, and handling the refusals as **`400`** (super-admin protection and role-in-use, message displayed verbatim with its count) — not 403 or 422 (research R11)
- [x] T040 [US1] Create `src/app/features/roles/roles.routes.ts` with `''`, `'new'`, `':id'`, `':id/edit'`, each carrying `data.permission` (`roles.show` / `roles.create` / `roles.update`), `data.breadcrumb`, and `canDeactivate: [unsavedChangesGuard]` on the form routes
- [x] T041 [US1] Add the **Administration** group with its **Roles** child to `src/app/layout/navigation/nav.config.ts` using the generated `roles.show` key
- [x] T042 [P] [US1] Add all `roles.*` copy to `public/i18n/en.json` and `public/i18n/ar.json` — list, form, detail, permission-type labels, confirmations, and success toasts

**Checkpoint**: Roles CRUD fully functional and demoable on its own.

---

## Phase 4: User Story 2 — Manage platform administrators (Priority: P1)

**Goal**: List, filter, create, edit, view, and delete administrators, with role assignment, optional
avatar, and filters that survive reload.

**Independent Test**: With at least one role present, list administrators, apply all four filters and
reload to confirm persistence, create an administrator with and without an avatar, edit one without
changing the password, and delete one.

### Tests for User Story 2 ⚠️ Write first, confirm they fail

- [x] T043 [P] [US2] Write `src/app/features/admins/services/admins-api.service.spec.ts` asserting every path and verb against `Modules/Admin/routes/admin-api.php:41-58` per contracts/admins-api.md, including **`PUT admins/{id}`** for a JSON update
- [x] T044 [P] [US2] Extend that spec: an image-carrying update posts to `admins/{id}` as `FormData` containing **`_method=PUT`**; an update payload **never contains `username`**; `isActive`/`blocked` serialize as `1`/`0` and never `true`/`false`; empty filters are omitted from the query string
- [x] T045 [P] [US2] Write `src/app/features/admins/pages/admin-list/admin-list.component.spec.ts` covering loading, empty, filtered-empty, error+retry, all four URL-driven filters, page reset on filter change, and permission-gated actions
- [x] T046 [P] [US2] Write `src/app/features/admins/pages/admin-form/admin-form.component.spec.ts` covering name min 6, E.164 phone, password policy, optional password on edit, absent username field on edit, blank username omitted on create, and 422 mapping onto `email`/`phone`
- [x] T047 [P] [US2] Write `src/app/shared/components/entity-select/entity-select.component.spec.ts` covering option loading from a `/list-dropdown` source, search filtering, and required-field integration

### Implementation for User Story 2

- [x] T048 [P] [US2] Create `AdminListQuery` in `src/app/features/admins/models/admin-filters.model.ts` with exactly `page`, `per_page`, `search`, `isActive`, `roleId`, `blocked` — the four filters `AdminsFilter` declares and `AdminController::indexFilters` whitelists; no sort
- [x] T049 [P] [US2] Create `AdminCreatePayload`, `AdminUpdatePayload` (`Omit<…, 'username'>`), and `ImportAdminsPayload` in `src/app/features/admins/models/admin-payload.model.ts` per data-model.md §2.2–2.3
- [x] T050 [P] [US2] Add `ADMIN_IMPORT_MAX_BYTES = 10240 * 1024`, `ADMIN_IMPORT_EXTENSIONS`, and an import-file validator to `src/app/shared/validators/admin-auth.validators.ts` (Laravel `max:` is **kilobytes** — research R13)
- [x] T051 [US2] Implement `AdminsApiService` extending `CrudApiService<Administrator>` in `src/app/features/admins/services/admins-api.service.ts` with `resourcePath = 'admins'`, `list()` typed to `Paginated<AdministratorListItem>`, and `listDropdown()`; make T043 pass
- [x] T052 [US2] Add `update()` transport selection to `admins-api.service.ts`: plain `PUT` with JSON when no image, `updateMultipart()` (`POST` + `_method=PUT`) when an image is attached, and strip `username` from every update payload; make T044 pass
- [x] T053 [US2] Build `EntitySelectComponent` in `src/app/shared/components/entity-select/entity-select.component.ts` — autocomplete over a `Paginated<DropdownOption>` source, requesting `per_page=100` and passing `search` server-side; make T047 pass
- [x] T054 [US2] Implement `AdminListComponent` in `src/app/features/admins/pages/admin-list/admin-list.component.ts` with `DataTableComponent` + `FilterBarComponent`; columns identity (avatar + name + username) / email / phone / role / active chip / blocked chip / **`created_at`** / actions. **`last_login_at` is not available on the list response** — plan.md D-1; make T045 pass
- [x] T055 [US2] Wire all four filters plus `page`/`per_page` into the URL in `admin-list.component.ts` via `shared/utils/list-query.ts`, resetting `page` to 1 on any filter change, with `replaceUrl: true` on search input
- [x] T056 [US2] Implement `AdminFormComponent` in `src/app/features/admins/pages/admin-form/admin-form.component.ts` reusing `adminNameValidators`, `adminEmailValidators`, `adminPhoneValidators`, `adminPasswordValidators`, `optionalAdminBirthDateValidators`, and `adminUsernameValidators`; `is_active`/`blocked` as explicit `0|1` controls; role via `EntitySelectComponent`; make T046 pass
- [x] T057 [US2] Add create/edit mode differences to `admin-form.component.ts`: username rendered on create only and **omitted from the payload when blank**; password required on create, optional on edit with both password fields omitted when empty
- [x] T058 [US2] Integrate `AvatarFieldComponent` and `validateAdminAvatar()` into `admin-form.component.ts`, rejecting bad type or size **before any request is made** (`ADMIN_AVATAR_MAX_BYTES = 5000 * 1024`)
- [x] T059 [US2] Implement `AdminDetailComponent` in `src/app/features/admins/pages/admin-detail/admin-detail.component.ts` showing identity, contact, role, active/blocked chips, and sign-in history (`last_login_at`, `login_attempts`, `last_failed_login_at` — detail-only fields); not-found state on 404
- [x] T060 [US2] Add delete with `ConfirmDialogComponent` to the admins list and detail, gated by `admins.destroy`
- [x] T061 [US2] Create `src/app/features/admins/admins.routes.ts` with `''`, `'new'`, `':id'`, `':id/edit'`, each carrying `data.permission`, `data.breadcrumb`, and `canDeactivate: [unsavedChangesGuard]` on the form routes
- [x] T062 [US2] Add the **Admins** child to the Administration group in `src/app/layout/navigation/nav.config.ts` using the generated `admins.show` key
- [x] T063 [P] [US2] Add all `admins.*` copy to `public/i18n/en.json` and `public/i18n/ar.json`

**Checkpoint**: Roles and Admins CRUD both work independently. Core MVP complete.

---

## Phase 5: User Story 3 — Permission-aware navigation and actions (Priority: P1)

**Goal**: Operators see only what their grant covers — the group hides when no child is permitted,
and every mutating control is gated.

**Independent Test**: Sign in as an operator granted only `admins.show` and confirm no mutating
control is reachable and the Roles entry is absent; sign in fully privileged and confirm all appear.

### Tests for User Story 3 ⚠️ Write first, confirm they fail

- [x] T064 [P] [US3] Write `src/app/layout/navigation/nav.config.spec.ts` asserting the Administration group hides when neither child is permitted, shows only Admins for an `admins.show`-only actor, and shows both for a fully privileged actor
- [x] T065 [P] [US3] Extend `role-list.component.spec.ts` and `admin-list.component.spec.ts` to assert every mutating control is absent for a view-only actor (`roles.create`, `roles.update`, `roles.destroy`, `admins.create`, `admins.update`, `admins.destroy`, `admins.deactivate`, `admins.reactivate`, `admins.export`, `admins.import`)

### Implementation for User Story 3

- [x] T066 [US3] Verify the sidebar hides a group whose children are all filtered out in `src/app/layout/sidebar/sidebar.component.ts`, adding the parent-level check if missing; make T064 pass
- [x] T067 [US3] Apply `*appHasPermission` with **generated keys only** to every action in `role-list`, `role-detail`, `admin-list`, and `admin-detail`; make T065 pass
- [x] T068 [US3] Confirm `permissionGuard` is applied via `canMatch` on every route in `roles.routes.ts` and `admins.routes.ts` and that an unpermitted direct navigation renders `/forbidden` **without ending the session**
- [x] T069 [P] [US3] Add an `aria-current` assertion for the active nav item to `src/app/layout/sidebar/sidebar.component.spec.ts`

**Checkpoint**: Gating verified end to end for both features.

---

## Phase 6: User Story 4 — Suspend and restore administrator access (Priority: P2)

**Goal**: Idempotent deactivate and reactivate, plus a separate non-idempotent active-state switch.

**Independent Test**: Deactivate an active admin, repeat it, then reactivate and repeat, confirming
the admin never flips unexpectedly.

### Tests for User Story 4 ⚠️ Write first, confirm they fail

- [x] T070 [P] [US4] Extend `admins-api.service.spec.ts` to assert `POST admins/{id}/deactivate`, `POST admins/{id}/reactivate`, and `POST admins/{id}/toggle-status` are three distinct calls with **no request body**
- [x] T071 [P] [US4] Extend `admin-list.component.spec.ts` to assert the deactivate control is gated by `admins.deactivate`, reactivate by `admins.reactivate`, and the switch by `admins.update`, and that the switch calls **`toggle-status`** — never `deactivate`

### Implementation for User Story 4

- [x] T072 [US4] Add `deactivate(id)`, `reactivate(id)`, and `toggleStatus(id)` to `src/app/features/admins/services/admins-api.service.ts`; make T070 pass
- [x] T073 [US4] Add deactivate and reactivate actions behind `ConfirmDialogComponent` to `admin-list.component.ts` and `admin-detail.component.ts`, each gated by its own permission key
- [x] T074 [US4] Add the labelled active-state switch gated by `admins.update`, calling `toggleStatus()`. **It must never call `deactivate()`** — the toggle is not idempotent and a double-click would reactivate (backend BUG-002); make T071 pass
- [x] T075 [US4] After any status action, refetch the affected record (or reload the list) and show the resulting state; do **not** attempt to distinguish "changed" from "already in that state" — the signal exists only in the discarded response `message` (research R9). Add a code comment recording this limitation
- [x] T076 [P] [US4] Add status-action copy and confirmation text to `public/i18n/en.json` and `public/i18n/ar.json`

**Checkpoint**: Status management complete and repeat-safe.

---

## Phase 7: User Story 5 — Privilege limits are explained, not silently enforced (Priority: P2)

**Goal**: Every 403 from `AdminPrivilegePolicy` shows the platform's own message and leaves the
session intact.

**Independent Test**: As a limited operator attempt to assign an All role and to modify a more
privileged admin; as any operator attempt self-deletion and a self status change. Each shows the
explanation and stays signed in.

### Tests for User Story 5 ⚠️ Write first, confirm they fail

- [x] T077 [P] [US5] Extend `role-form.component.spec.ts` to assert a 403 renders the server message inline, keeps the form populated, and does **not** navigate or sign out
- [x] T078 [P] [US5] Extend `admin-form.component.spec.ts` for the same, covering `cannot-assign-privileged-role`, `cannot-mutate-more-privileged-admin`, and `cannot-change-own-security-fields`
- [x] T079 [P] [US5] Extend `admin-list.component.spec.ts` to assert a 403 from a list action surfaces as a toast and leaves the row unchanged, covering `cannot-delete-self` and `cannot-disable-last-privileged-admin`

### Implementation for User Story 5

- [x] T080 [US5] Ensure every form submit path in `role-form.component.ts` and `admin-form.component.ts` sets `SKIP_FORBIDDEN_TOAST` and renders `error.message` inline, so a refusal never appears as both a toast and a banner; make T077–T078 pass
- [x] T081 [US5] Ensure list-level actions in `admin-list.component.ts` and `role-list.component.ts` leave the global 403 toast enabled and refetch rather than mutating local state optimistically; make T079 pass
- [x] T082 [US5] Confirm no route in this feature redirects to `/forbidden` or clears the session on a 403 — only `permissionGuard` (a route-level check) may route to `/forbidden`; action-level 403s stay in place
- [x] T083 [US5] Add a code comment in `admin-form.component.ts` recording that the self-security-field rule is **not** replicated client-side (it depends on server state the client cannot evaluate) and is surfaced from the server message per FR-005

**Checkpoint**: All privilege refusals handled without session loss.

---

## Phase 8: User Story 6 — Bulk export and import of administrators (Priority: P2)

**Goal**: Async export with polling and download, plus import and dry-run validation with
client-side file limits.

**Independent Test**: Start an export, watch it progress to completion, download the file; upload an
oversized or wrong-type file and confirm rejection before upload.

### Tests for User Story 6 ⚠️ Write first, confirm they fail

- [x] T084 [P] [US6] Write `src/app/core/api/export-job.service.spec.ts` with fake timers asserting: polls every 3 s; stops on `COMPLETED`, `FAILED`, and `EXPIRED`; stops on destroy; caps at 40 polls then enters a timeout state
- [x] T085 [P] [US6] Extend that spec: a `success: false` envelope carrying the `job_expired` message maps to the **expired** phase (expiry arrives two ways — research R12); a `400` empty-export response starts **no polling**
- [x] T086 [P] [US6] Extend `admins-api.service.spec.ts` for `POST admins/export`, `GET admins/export/{job}/status`, `GET admins/export/{job}/download` (**`responseType: 'blob'`**), `POST admins/import`, `POST admins/import/validate`, and `GET admins/import/validate/{job}/status`
- [x] T087 [P] [US6] Extend that spec to assert the status parser accepts the **string** `"COMPLETED"` and rejects the int `3`
- [x] T088 [P] [US6] Write `src/app/shared/components/import-dialog/import-dialog.component.spec.ts` covering rejection of a wrong extension and of a file over `10240 * 1024` bytes **with no request issued**, and `chunk_size` range validation (10–1000)

### Implementation for User Story 6

- [x] T089 [US6] Implement `ExportJobService` in `src/app/core/api/export-job.service.ts` — `timer(0, 3000)` + `switchMap` + `takeWhile` on the terminal predicate + `takeUntilDestroyed`, with the 40-poll cap; make T084–T085 pass
- [x] T090 [US6] Add `startExport(filters)`, `exportStatus(jobId)`, and `downloadExport(jobId)` (blob) to `src/app/features/admins/services/admins-api.service.ts`; make T086–T087 pass
- [x] T091 [US6] Add `startImport(payload)`, `startImportValidation(payload)`, and `importValidationStatus(jobId)` to the same service, all sending `FormData`
- [x] T092 [US6] Build `ExportButtonComponent` in `src/app/shared/components/export-button/export-button.component.ts` covering all phases: starting → polling with progress → download on `COMPLETED`, **re-run on `EXPIRED` (never a dead link)**, error on `FAILED`, cooldown on `429`, and the `400` "no admins found" message with no polling
- [x] T093 [US6] Build `ImportDialogComponent` in `src/app/shared/components/import-dialog/import-dialog.component.ts` enforcing extension and size **before upload**, with `chunk_size` and `override` controls; make T088 pass
- [x] T094 [US6] Add the dry-run validation flow to `import-dialog.component.ts` — start the preview job, poll `import/validate/{job}/status`, and render the `preview` payload **defensively as labelled key/value rows** over whatever keys arrive (plan.md OPEN-3)
- [x] T095 [US6] Handle the real import as **fire-and-forget** in `import-dialog.component.ts`: confirm dispatch and report background processing with **no polling** — there is no import status route (research R12). Add a comment recording this
- [x] T096 [US6] Wire `ExportButtonComponent` and `ImportDialogComponent` into the `admin-list.component.ts` toolbar, gated by `admins.export` and `admins.import`, passing the current list filters to the export
- [x] T097 [US6] Confirm **no export control exists on any roles screen** — the backend provides none (FR-044)
- [x] T098 [P] [US6] Add export/import copy including every job-status label to `public/i18n/en.json` and `public/i18n/ar.json`

**Checkpoint**: Export and import complete with bounded, torn-down polling.

---

## Phase 9: User Story 7 — Complete, resilient screen states (Priority: P3)

**Goal**: Every screen communicates loading, empty, filtered-empty, error, and not-found, and works
in dark mode, RTL, and at mobile width.

**Independent Test**: Force each state on each screen and inspect at both widths in both appearances
and both reading directions.

### Tests for User Story 7 ⚠️ Write first, confirm they fail

- [x] T099 [P] [US7] Extend both list specs to assert **filtered-empty is distinct from empty** and offers a clear-filters action, while empty offers create when permitted
- [x] T100 [P] [US7] Extend `role-detail.component.spec.ts` and `admin-detail.component.spec.ts` to assert a 404 renders the not-found state and does **not** sign out

### Implementation for User Story 7

- [x] T101 [US7] Add distinct empty and filtered-empty states to `role-list.component.ts` and `admin-list.component.ts` using `EmptyStateComponent`; make T099 pass
- [x] T102 [US7] Add loading and error+retry states to all four list and detail screens using `ErrorStateComponent` and the existing skeleton component
- [x] T103 [US7] Add the not-found state to `role-detail.component.ts`, `admin-detail.component.ts`, and both edit forms using `NotFoundStateComponent`; make T100 pass
- [x] T104 [US7] Implement the stacked-card layout below the `md` breakpoint in `src/app/shared/components/data-table/data-table.component.ts` — **not** horizontal scrolling (plan §8.6)
- [x] T105 [US7] Verify all six screens in dark mode and fix contrast on chips, table borders, and the permission matrix in the relevant component SCSS
- [x] T106 [US7] Verify all six screens in RTL (Arabic) and fix mirroring of layout, alignment, and icons
- [x] T107 [US7] Accessibility pass across all six screens: semantic table markup, labelled controls, visible focus, keyboard-operable menus and dialogs, and dialog focus trap/restore

**Checkpoint**: All states and presentation modes verified.

---

## Phase 10: Polish & Cross-Cutting Concerns

- [x] T108 [P] Write `admin-dashboard-frontend-documentation/features/roles.md` covering endpoints, permissions, screens, states, and the 400-refusal behavior
- [x] T109 [P] Write `admin-dashboard-frontend-documentation/features/admins.md` covering endpoints, permissions, screens, the multipart update contract, status actions, and export/import
- [x] T110 Audit `public/i18n/en.json` and `public/i18n/ar.json` for key parity and confirm **no untranslated key string can render** on any screen in this feature
- [x] T111 Grep the feature for hand-written permission keys and enum literals; every one must import from `@core/authorization/permission-keys` or `@domain/enums`
- [x] T112 Grep the feature for `HttpClient` in components, storage access outside `token.storage.ts`, `any` in exported signatures, and non-null assertions — all must be absent (Constitution I)
- [x] T113 Confirm no request from this feature sends `X-Tenant-ID` and that no role or admin payload carries `tenant_id`; extend `src/app/core/interceptors/no-tenant-header.spec.ts` to cover the new endpoints
- [x] T114 Verify every subscription, timer, and poll in the feature has explicit teardown (Constitution IV)
- [x] T115 Run the full quickstart: all 15 scenarios in [quickstart.md](./quickstart.md), capturing light/dark/RTL screenshots for the visual verification note
- [ ] T116 Run `npm test`, `npm run build`, and `npm run gen:types:check` and confirm all three pass

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1 (Setup)** — no dependencies
- **Phase 2 (Foundational)** — depends on Phase 1; **blocks every user story**
- **Phase 3 (US1)** / **Phase 4 (US2)** — depend on Phase 2; independent of each other
- **Phase 5 (US3)** — depends on US1 and/or US2 existing (it gates their controls)
- **Phase 6 (US4)** / **Phase 8 (US6)** — depend on US2 (both extend the admins feature)
- **Phase 7 (US5)** — depends on US1 and US2 forms existing
- **Phase 9 (US7)** — depends on the screens it hardens
- **Phase 10 (Polish)** — depends on all delivered stories

### Story dependencies

| Story                  | Depends on                                                    | Independently testable after                 |
| ---------------------- | ------------------------------------------------------------- | -------------------------------------------- |
| US1 Roles (P1)         | Foundational                                                  | Phase 3 — full roles CRUD, no admins needed  |
| US2 Admins (P1)        | Foundational; needs ≥1 role to exist as **data**, not as code | Phase 4                                      |
| US3 Gating (P1)        | US1 or US2                                                    | Phase 5 — testable with either feature alone |
| US4 Status (P2)        | US2                                                           | Phase 6                                      |
| US5 Privilege (P2)     | US1, US2                                                      | Phase 7                                      |
| US6 Export/Import (P2) | US2                                                           | Phase 8                                      |
| US7 States (P3)        | US1, US2                                                      | Phase 9                                      |

### Within each story

Tests first and failing → models → services → shared components → screens → routes → nav → i18n.

### Parallel opportunities

- T001, T002, T004 (Setup)
- T007–T013, T015, T017, T019 (Foundational — different files)
- T021–T027 (all US1 tests)
- T028, T029, T032 (US1 models and the standalone translatable input)
- T043–T047 (all US2 tests)
- T048, T049, T050 (US2 models and validators)
- T084–T088 (all US6 tests)
- T108, T109 (feature docs)
- **Cross-story**: after Phase 2, US1 and US2 can be built by two developers in parallel

---

## Parallel Example: User Story 1

```bash
# All US1 tests together (write first, confirm failing):
Task: "roles-api.service.spec.ts — assert paths and verbs vs admin-api.php:29-37"
Task: "permissions-api.service.spec.ts — assert keyed-object parsing and sort order"
Task: "role-list.component.spec.ts — loading/empty/error/URL filters/gated actions"
Task: "role-form.component.spec.ts — validation, 422 on en.name, unsaved-changes"
Task: "permission-matrix.component.spec.ts — grouping, select-all, unknown keys"
Task: "translatable-input.component.spec.ts — per-locale controls and errors"

# Then models and the standalone component in parallel:
Task: "RoleListQuery in features/roles/models/role-filters.model.ts"
Task: "RolePayload in features/roles/models/role-payload.model.ts"
Task: "TranslatableInputComponent in shared/components/translatable-input/"
```

---

## Implementation Strategy

### MVP (User Story 1 only)

1. Phase 1 Setup → 2. Phase 2 Foundational (**critical — blocks everything**) →
2. Phase 3 US1 → 4. **STOP and validate**: quickstart Scenarios 2–5 →
3. Demoable: an operator can define who may operate the platform.

### Incremental delivery

1. Setup + Foundational → contract corrections proven by tests
2. **+ US1** → Roles CRUD → validate → demo (**MVP**)
3. **+ US2** → Admins CRUD → validate → demo (**core feature complete**)
4. **+ US3** → gating verified across both
5. **+ US4, US5** → status management and privilege messaging
6. **+ US6** → export/import
7. **+ US7 + Polish** → states, dark/RTL/mobile, docs, gates

### Parallel team strategy

After Phase 2: Developer A takes US1 (roles + permission matrix + translatable input),
Developer B takes US2 (admins + entity select). They converge on US3. US4/US5/US6 then split
cleanly — US4 and US6 both touch `admin-list.component.ts`, so sequence those two or coordinate.

---

## Notes

- `[P]` = different files, no dependency on incomplete work
- Tests are **required** here (Constitution II), not optional; write them failing first
- Commit after each task or logical group; mark `[X]` as tasks land
- Every task that touches the wire restates its contract rule — the failure mode for these is a
  silent data defect (a saved record missing its avatar, a role saved with the wrong permission
  type), not a visible error
- Do not run `ng serve` or `ng build` unless asked; targeted `ng test --filter <pattern>` during
  implementation is expected
- Never edit `Laravel-Multitenancy-Ecommerce-Single-DB/` or
  `/tagus/` — both are read-only references
- Accepted test gap: this feature ships no automated integration/E2E layer because its navigation and permission-gating flows are provable at component level; manual quickstart run T115 is the compensating check
