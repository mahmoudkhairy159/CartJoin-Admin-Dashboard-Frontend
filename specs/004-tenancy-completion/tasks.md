---

description: "Task list for Tenancy — Branches, Trading Hours & Owners"
---

# Tasks: Tenancy — Branches, Trading Hours & Owners

**Input**: Design documents from `/specs/004-tenancy-completion/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/tenant-branches-api.md](./contracts/tenant-branches-api.md), [quickstart.md](./quickstart.md)

**Tests**: **REQUIRED.** Constitution Principle II mandates coverage at the lowest layer that proves each behaviour, and **SC-016** names the specific suites. Test tasks precede their implementation and must fail first.

**Organization**: Grouped by user story so each is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1–US7, matching spec.md
- File paths are exact and relative to the repository root

## Non-negotiables carried from Phase 0

Four verified constraints shape many tasks below. Re-deriving or "fixing" them in code is wrong:

- **B-001** — Branch `phone`, `email`, `created_at`, `updated_at` are `null` on **both** list and detail. Never render them as columns or detail fields.
- **B-002** — The platform's "slots required when open" check never fires. The client must enforce it.
- **B-003** — `owner_ids` must be non-empty. "Remove all owners" is impossible.
- **B-004** — `createdBetween`, `createdBy`, `updatedBy` are accepted and silently discarded. Never build, parse or send them.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Typed foundations every later phase imports. No behaviour yet.

- [X] T001 [P] Create `src/app/domain/models/tenant-branch.model.ts` with `TenantBranch`, `TenantBranchListItem`, `TenantBranchTranslation`, `BranchOwningTenant` and `BranchAddress` per [data-model.md](./data-model.md). Both `TenantBranch` and `TenantBranchListItem` MUST omit `phone`, `email`, `created_at` and `updated_at` entirely (**B-001**). `BranchAddress` MUST mark `type`, `label`, `phone`, `city_id`, `state_id`, `country_id` and `postal_code` as read-only display fields.
- [X] T002 [P] Create `src/app/domain/models/working-hours.model.ts` with `WorkingDay` and `WorkingSlot` write types only. Declare **no** read/response type — the platform never returns trading hours (**D-003**), and a read type would invite a component to consume it.
- [X] T003 [P] Create `src/app/domain/models/tenant-admin.model.ts` with a minimal `TenantAdminOption` (`id`, `name`, `email`, `image_url`). Add a file-header comment stating that feature 005 **extends** this model rather than replacing it (**OPEN-13**).
- [X] T004 [P] Create `src/app/features/tenant-branches/tenant-branches.permissions.ts` exporting `TENANT_BRANCH_PERMISSIONS` with `show`, `create`, `update`, `destroy`, `export`, `import`, typed `as const satisfies Record<string, PermissionKey>`. Mirror `src/app/features/tenants/tenants.permissions.ts`.
- [X] T005 [P] Create `src/app/features/tenant-branches/models/tenant-branch-filters.model.ts` with `TenantBranchListQuery` and a `FilterSpec` for exactly `search` and `tenantId`. Do **not** declare `createdBetween`, `createdBy` or `updatedBy` (**B-004**) and do not declare `sort` (**A-001**).
- [X] T006 [P] Create `src/app/features/tenant-branches/models/tenant-branch-payload.model.ts` with `TenantBranchCreatePayload` (carrying `tenant_id`) and `TenantBranchUpdatePayload` (**not** carrying `tenant_id`, per FR-022).
- [X] T007 [P] Add `validateTenantBranchImportFile` to `src/app/shared/validators/tenant.validators.ts`, accepting `xlsx`/`xls`/`csv` up to 10,485,760 bytes. Reuse the existing tenant import limit rather than redeclaring a literal.

**Checkpoint**: Types and constants compile. Nothing wired.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The filter-bar capability, API service, routes and navigation every story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T008 Extend `src/app/shared/components/filter-bar/filter-bar.component.spec.ts` first: assert that a `{ kind: 'select' }` definition behaves exactly as today, that a `{ kind: 'entity' }` definition renders a searchable remote picker and emits the selected id, and that a definition with **no** `kind` still behaves as a select so existing callers are unaffected. Tests MUST fail.
- [X] T009 Extend `src/app/shared/components/filter-bar/filter-bar.component.ts`: turn `FilterDefinition` into a discriminated union of `{ kind?: 'select' }` (default, unchanged) and `{ kind: 'entity' }` backed by an `EntitySelectSource`, reusing `src/app/shared/components/entity-select/entity-select.component.ts` for the entity case. `FilterBarQuery` stays a scalar record — the entity filter emits an id. Do **not** add a date-range kind (**R-111**). T008 must now pass.
- [X] T010 Run `ng test --filter filter-bar` plus the roles, admins and tenants list specs to prove the filter-bar change is backward compatible. All existing list specs MUST pass unchanged; if any needs editing, the union default is wrong.
- [ ] T011 Write `src/app/features/tenant-branches/services/tenant-branches-api.service.spec.ts` asserting path **and verb** for every method against [contracts/tenant-branches-api.md](./contracts/tenant-branches-api.md). Must cover: `listByTenant` addresses **`tenant-branches/tenant/{tenantId}`** and not `tenant-branches/{id}/…` (**R-106**); `tenant_id` is present on create and **absent** from update even when supplied; `search` and `tenantId` serialize camelCase and `per_page` snake_case; **no `createdBetween`/`createdBy`/`updatedBy` param is ever sent** (**B-004**); no `sortBy`/`sortDirection` is ever sent; `startExport` carries the current filters; there is **no** `toggleActive` method (**R-105**). Tests MUST fail.
- [ ] T012 Implement `src/app/features/tenant-branches/services/tenant-branches-api.service.ts` extending `CrudApiService<TenantBranch, number, TenantBranchListItem>` with `super(api, 'tenant-branches', { importFileValidator: validateTenantBranchImportFile })` — **no** `toggleActiveVerb`, since branches have no active state. Add an explicit `listByTenant(tenantId, query)` with a hand-written path, override `list()` and `startExport()` through a `toBranchQueryRecord()` helper, and override `update()` to strip `tenant_id`. T011 must now pass.
- [ ] T013 [P] Create `src/app/features/tenant-branches/tenant-branches.routes.ts` using `createCrudRoutes({ namespace: 'tenantBranches', permissions: TENANT_BRANCH_PERMISSIONS, loaders: { list, form, detail } })`.
- [ ] T014 Register the `tenant-branches` route in `src/app/app.routes.ts` under the dashboard layout, guarded by `permissionGuard` with `data: { permission: TENANT_BRANCH_PERMISSIONS.show, title: 'tenantBranches.title', breadcrumb: 'tenantBranches.title' }`. Mirror the existing `tenants` entry.
- [ ] T015 Add a **Branches** child to the existing **Tenancy** group in `src/app/layout/navigation/nav.config.ts` (`route: '/tenant-branches'`, `permission: TENANT_BRANCH_PERMISSIONS.show`, icon `ri-map-pin-line`), after Tenants.
- [ ] T016 [P] Add the `tenantBranches` subtree plus `nav.branches` to `public/i18n/en.json` and `public/i18n/ar.json`, covering `title`, `list.*`, `detail.*`, `form.*` (including the FR-028 "not returned by the platform" note on phone and email), `filters.*`, `actions.*`, `delete.*`, `states.*`. Both files MUST have identical key sets.

**Checkpoint**: `/tenant-branches` resolves, is permission-guarded, and the filter bar can render a remote entity picker. Screens are still shells.

---

## Phase 3: User Story 1 — Browse branches across every tenant (Priority: P1) 🎯 MVP

**Goal**: An operator can browse, search and filter every tenant's branches, with each row's owning tenant unambiguous, and open any branch's detail.

**Independent Test**: Sign in with `tenant-branches.show`, browse the list, apply search and tenant filters individually and together, reload to confirm persistence, page, and open a detail screen.

### Tests for User Story 1 ⚠️

- [ ] T017 [P] [US1] Write `src/app/features/tenant-branches/pages/tenant-branch-list/tenant-branch-list.component.spec.ts` covering: loading, empty, filtered-empty, error-with-retry and out-of-range-page recovery; both filters round-tripping through the URL with a page reset; **every row rendering its owning tenant** (SC-001 guard); **no phone, email or timestamp column** (**B-001** guard); **no created-by, updated-by or date-range control rendered and no such param sent** (**B-004** guard); no sortable column. Tests MUST fail.
- [ ] T018 [P] [US1] Write `src/app/features/tenant-branches/pages/tenant-branch-detail/tenant-branch-detail.component.spec.ts` covering: name, full address with coordinates, owning tenant and audit attribution rendered; **no phone, email or timestamp field rendered** (**B-001** guard); read-only address extras rendered only when supplied and never as inputs (**A-006**); a 404 rendering not-found without signing out. Tests MUST fail.

### Implementation for User Story 1

- [ ] T019 [P] [US1] Create `src/app/features/tenant-branches/pages/tenant-branch-list/tenant-branch-list-view.ts` projecting columns and row actions: branch name, **owning tenant** (via `user-info` bound to the embedded `tenant` relation — no extra request), and address summary. No phone, email or timestamp column.
- [ ] T020 [US1] Implement `src/app/features/tenant-branches/pages/tenant-branch-list/tenant-branch-list.component.ts` using `ListPageController`, `filter-bar` (with the tenant filter as `kind: 'entity'` sourced from `TenantsApiService.listDropdown`) and `data-table`. Server-side paging from `Paginated<T>`, all five states, `changeDetection: OnPush`. T017 must now pass.
- [ ] T021 [US1] Implement `src/app/features/tenant-branches/pages/tenant-branch-detail/tenant-branch-detail.component.ts` using `entity-card`, `not-found-state` and a coordinate display. Render the owning tenant prominently. `changeDetection: OnPush`. T018 must now pass.
- [ ] T022 [US1] Add a translated hint on the list's search field noting that search also matches phone, email and address even though phone and email are not columns (**B-001**). Update `public/i18n/{en,ar}.json`.

**Checkpoint**: The cross-tenant branch list and detail are fully functional and independently demoable. **MVP.**

---

## Phase 4: User Story 2 — Create and maintain a branch (Priority: P1)

**Goal**: An operator can create, edit and delete branches, with per-tenant name uniqueness surfaced correctly and the owning tenant fixed at creation.

**Independent Test**: Create a branch under a chosen tenant; create a second with the same name under a *different* tenant (succeeds); create a third with that name under the *same* tenant (fails onto the name field); edit one; delete one.

### Tests for User Story 2 ⚠️

- [ ] T023 [P] [US2] Write `src/app/features/tenant-branches/pages/tenant-branch-form/tenant-branch-form.component.spec.ts` covering: the owning-tenant selector required on create and **absent** on edit (FR-022); per-locale names required; coordinates accepted at exactly ±90/±180 and rejected beyond; phone rejected unless `^\+\d{10,15}$`; **the FR-028 "not returned by the platform" note present on both phone and email**; a per-locale duplicate-name 422 mapping onto the correct locale field; the edit form pre-filled from `translations`; unsaved-changes reporting. Tests MUST fail.
- [ ] T024 [P] [US2] Extend the list and detail specs with delete coverage: the confirmation names the branch, dismissing sends no request, and confirming refreshes the list. Tests MUST fail.

### Implementation for User Story 2

- [ ] T025 [P] [US2] Create `src/app/features/tenant-branches/pages/tenant-branch-form/tenant-branch-form-payload.ts` mapping the form model to create/update payloads and **stripping `tenant_id` on update** (FR-022) — in the mapper, not the template, so a stale model cannot resubmit it.
- [ ] T026 [US2] Implement `src/app/features/tenant-branches/pages/tenant-branch-form/tenant-branch-form.component.ts` serving create and edit, using `translatable-input` for names, `entity-select` for the owning tenant (create only; read-only context on edit), numeric coordinate inputs with inclusive bounds, and `form-errors` + `focus-first-invalid` for 422 mapping. `changeDetection: OnPush`. T023 must now pass.
- [ ] T027 [US2] Wire delete on both the list row and the detail screen through `confirm-dialog`, naming the branch. Refresh the list on success. T024 must now pass.

**Checkpoint**: Full branch CRUD. With US1 this is a shippable branch-management slice.

---

## Phase 5: User Story 7 — Permission-aware navigation and actions (Priority: P1)

**Goal**: An operator is never shown a control their grant would refuse.

**Independent Test**: Sign in view-only and confirm no mutating control is reachable; sign in fully privileged and confirm every control appears.

**Note**: Gating is applied inline as each control is built. This phase verifies it as a whole.

### Tests for User Story 7 ⚠️

- [ ] T028 [P] [US7] Extend `tenant-branch-list.component.spec.ts` with gating coverage: with only `tenant-branches.show`, the create, edit, delete, export and import controls are all absent; each permission granted individually reveals only its own control.
- [ ] T029 [P] [US7] Extend `tenant-branch-detail.component.spec.ts` with the same per-permission gating coverage for the detail action set.
- [ ] T030 [P] [US7] Create `src/app/features/tenant-branches/tenant-branches.routes.spec.ts` asserting all four routes carry `permissionGuard` with the correct key and that both form routes carry `unsavedChangesGuard`.

### Implementation for User Story 7

- [ ] T031 [US7] Audit every control across the branch list, detail and form for an `*appHasPermission` gate using a key from `TENANT_BRANCH_PERMISSIONS`. Verify the Branches nav entry is hidden without `tenant-branches.show` and that a direct visit to `/tenant-branches/new` without `tenant-branches.create` is refused **without** ending the session. T028–T030 must now pass.

**Checkpoint**: Safe to expose to operators with partial grants.

---

## Phase 6: User Story 3 — A tenant's branches, from the tenant (Priority: P2)

**Goal**: A tenant's detail screen gains tabs, with a Branches tab listing only that tenant's branches.

**Independent Test**: Open a tenant with several branches, confirm the tab lists only its own, page through them, and use the tab's add action to create a branch pre-scoped to that tenant.

### Tests for User Story 3 ⚠️

- [ ] T032 [P] [US3] Write `src/app/features/tenants/pages/tenant-detail/tabs/tenant-branches-tab/tenant-branches-tab.component.spec.ts` covering: only the viewed tenant's branches listed; **no owning-tenant column** (FR-030); **no branch request issued until the tab is selected** (Principle IV); the empty state offering to add the first branch; the add action pre-selecting and fixing the tenant; the tab absent without `tenant-branches.show`. Tests MUST fail.
- [ ] T033 [P] [US3] Extend `src/app/features/tenants/pages/tenant-detail/tenant-detail.component.spec.ts` to assert the tab shell renders an Overview tab carrying the previous content, with no regression to the existing detail assertions.

### Implementation for User Story 3

- [ ] T034 [US3] Add a Material tab shell to `src/app/features/tenants/pages/tenant-detail/tenant-detail.component.html` and `.ts`, ported from `tagus/src/app/ui-kit/tabs`, moving the existing content into an **Overview** tab. Feature 005 adds an Admins tab beside it, so keep the tab list data-driven. T033 must now pass.
- [ ] T035 [US3] Implement `src/app/features/tenants/pages/tenant-detail/tabs/tenant-branches-tab/tenant-branches-tab.component.ts` calling `TenantBranchesApiService.listByTenant()`, deferring its first fetch until the tab is selected, rendering no owning-tenant column, and gating on `tenant-branches.show`. `changeDetection: OnPush`. T032 must now pass.
- [ ] T036 [US3] Wire the tab's add action to open the branch create form with the owning tenant pre-selected and fixed (FR-032).

**Checkpoint**: A tenant's branches are reachable from the tenant, and the tab shell is ready for feature 005.

---

## Phase 7: User Story 4 — Set a tenant's trading hours (Priority: P2)

**Goal**: An operator can write a tenant's full seven-day trading week, warned that it replaces rather than amends.

**Independent Test**: Open the editor, confirm the warning appears before any entry and nothing is pre-filled, mark days open with ranges and others closed, save, and confirm all seven days are submitted.

### Tests for User Story 4 ⚠️

- [ ] T037 [P] [US4] Write `src/app/shared/components/working-hours-editor/working-hours-editor.component.spec.ts` covering: all seven days rendered from the generated `WeekDay` enum with names from i18n (FR-034); nothing pre-filled; an open day with no slot **blocking save** (**B-002** — the platform will not catch this); a range whose start is not before its end blocked before submission; a day marked closed clearing and hiding its slots; times emitted as `HH:mm` with no seconds. Tests MUST fail.
- [ ] T038 [P] [US4] Extend `src/app/features/tenants/services/tenants-api.service.spec.ts`: `updateWorkingHours` issues **`PUT`** to **`tenants/update-working-hours/{id}`** and **not** `tenants/{id}/update-working-hours` (**R-107**), and always submits all seven days. Tests MUST fail.

### Implementation for User Story 4

- [ ] T039 [P] [US4] Implement `src/app/shared/components/working-hours-editor/working-hours-editor.component.ts` as a shared control composed from Tagus primitives — per-day expansion panels (`ui-kit/expansion`), an open/closed slide toggle (`ui-kit/slide-toggle`) and time inputs (`ui-kit/form-field`). It owns validation only; it does not call the API. `changeDetection: OnPush`. T037 must now pass.
- [ ] T040 [US4] Add `updateWorkingHours(id, payload)` to `src/app/features/tenants/services/tenants-api.service.ts` with the hand-written path `tenants/update-working-hours/{id}` — `CrudApiService` has no shape for an action-before-identifier path. T038 must now pass.
- [ ] T041 [US4] Implement `src/app/features/tenants/pages/tenant-working-hours/tenant-working-hours.component.ts` hosting the editor, gated on `tenants.update`, reached from the tenant detail screen. It MUST render the replace-not-amend notice **before any data entry** (FR-033) and require an explicit confirmation on save (FR-040). Report unsaved changes for `unsavedChangesGuard`.
- [ ] T042 [US4] Add the route for the working-hours editor to `src/app/features/tenants/tenants.routes.ts` with `permissionGuard` on `tenants.update` and `unsavedChangesGuard`, plus its i18n keys in `public/i18n/{en,ar}.json`.

**Checkpoint**: Trading hours can be written, with the blind-overwrite hazard mitigated by notice and confirmation.

---

## Phase 8: User Story 5 — Assign a tenant's owners (Priority: P2)

**Goal**: An operator can replace a tenant's owner set, warned that it replaces rather than amends and blocked from emptying it.

**Independent Test**: Open the editor for a tenant with administrators, confirm nothing is pre-selected and the warning shows, confirm an empty selection is blocked, select two and save.

### Tests for User Story 5 ⚠️

- [ ] T043 [P] [US5] Write `src/app/features/tenant-admins/services/tenant-admins-api.service.spec.ts` asserting `listByTenant` addresses `tenant-admins/tenant/{tenantId}` (**R-106**, literal segment before the identifier). Tests MUST fail.
- [ ] T044 [P] [US5] Write `src/app/features/tenants/pages/tenant-owners/tenant-owners.component.spec.ts` covering: candidates sourced only from the tenant's own administrators; **nothing pre-selected** (FR-042); the replace-not-amend notice before any selection; **an empty selection blocked before submission with no request sent** (**B-003**); the no-administrators state; the **cannot-view-administrators** state for an operator lacking `tenant-admins.show` (**R-103**); success not claiming to show the resulting set (FR-046). Tests MUST fail.
- [ ] T045 [P] [US5] Extend `tenants-api.service.spec.ts`: `updateOwners` issues **`PUT`** to **`tenants/update-owners/{id}`** and **not** `tenants/{id}/update-owners` (**R-107**), and an empty `owner_ids` array never reaches the wire (**B-003**). Tests MUST fail.

### Implementation for User Story 5

- [ ] T046 [P] [US5] Create `src/app/features/tenant-admins/services/tenant-admins-api.service.ts` exposing **only** `listByTenant(tenantId, query)`. Add a file-header comment stating that feature 005 **extends** this service with full CRUD rather than creating a second one (**OPEN-13**). T043 must now pass.
- [ ] T047 [US5] Add `updateOwners(id, payload)` to `src/app/features/tenants/services/tenants-api.service.ts` with the hand-written path `tenants/update-owners/{id}`, rejecting an empty `owner_ids` before dispatch. T045 must now pass.
- [ ] T048 [US5] Implement `src/app/features/tenants/pages/tenant-owners/tenant-owners.component.ts` using an autocomplete plus chips (`ui-kit/autocomplete`, `ui-kit/chips`) for the selection, gated on `tenants.update`. Render the replace-not-amend notice before any selection, block an empty selection with an explanatory message, and render distinct unavailable states for "tenant has no administrators" and "you cannot view this tenant's administrators". Require an explicit confirmation on save (FR-047). T044 must now pass.
- [ ] T049 [US5] Add the route for the owners editor to `src/app/features/tenants/tenants.routes.ts` with `permissionGuard` on `tenants.update` and `unsavedChangesGuard`, plus its i18n keys in `public/i18n/{en,ar}.json`.

**Checkpoint**: All of decision **D-003**'s scope is delivered, hazard-mitigated.

---

## Phase 9: User Story 6 — Export and import branches (Priority: P3)

**Goal**: An operator can export the filtered branch list and import branches from a spreadsheet.

**Independent Test**: Apply a filter, export, watch it complete, download. Export a zero-match filter and confirm no polling starts. Run a dry-run validation, then a real import.

### Tests for User Story 6 ⚠️

- [ ] T050 [P] [US6] Extend `tenant-branches-api.service.spec.ts` with job coverage: `startExport` carries the current filters; a zero-match `400` surfaces the message and starts **no** polling; job status parses from the `TenantBranchExportJobStatus` **name** string; `startImport` and `startImportValidation` reject an oversized or wrong-type file before any request. Tests MUST fail.
- [ ] T051 [P] [US6] Extend `tenant-branch-list.component.spec.ts` with toolbar coverage: export phases (`starting` → `polling` → `ready`, plus `failed`, `expired` → re-run with no download link, and poll-budget exhaustion → manual re-check); polling stops on any terminal state and on component destroy. Tests MUST fail.

### Implementation for User Story 6

- [ ] T052 [US6] Wire `export-button` on the branch list toolbar to the service's job methods via `core/api/export-job.service`, passing the current filter state, with teardown on destroy (FR-051).
- [ ] T053 [US6] Wire `import-dialog` on the branch list toolbar to `startImport` and `startImportValidation`, enforcing `validateTenantBranchImportFile` before upload and exposing `chunk_size` and `override` within the platform's ranges. Render the validation preview defensively (FR-053). T050–T051 must now pass.

**Checkpoint**: All in-scope user stories complete.

---

## Phase 10: Polish & Cross-Cutting Concerns

- [ ] T054 [P] Verify every user-visible string resolves from `public/i18n/{en,ar}.json` with no untranslated key rendered, and that both files have identical key sets (FR-062, SC-011).
- [ ] T055 [P] Visual verification of the branch list, detail and form, the Branches tab, the working-hours editor and the owners editor in light, dark, LTR and RTL, at desktop and narrow widths. Confirm lists become stacked cards under 768px. Record the verification note the constitution requires (FR-056, SC-012).
- [ ] T056 [P] **Regression pass on the filter-bar change**: open Roles, Admins and Tenants and confirm every existing filter still renders and still filters. The change to `FilterDefinition` touches every list in the application.
- [ ] T057 [P] Confirm the only additions under `src/app/shared/` are the `filter-bar` extension and `working-hours-editor` (**R-101**). Any third addition means the plan's scope claim was wrong and must be recorded as a constitution exception with rationale.
- [ ] T058 [P] Confirm every subscription, poll and timer introduced by this feature has explicit teardown (FR-064, Principle IV).
- [ ] T059 [P] Confirm no request from this feature carries an `X-Tenant-ID` header, and that owning-tenant scope always comes from a typed route parameter or explicit selection — never from a display label (FR-063, SC-015, Principle V).
- [ ] T060 [P] Update `documentation/features/tenant-branches.md` to record **B-001** (no phone/email/timestamps on list **or** detail) and **B-004** (three filters accepted but discarded). The existing doc predates both findings.
- [ ] T061 [P] Update `documentation/features/tenants.md` to record that the working-hours and owners editors now exist, that they are blind by decision **D-003**, and that the owner set cannot be emptied (**B-003**).
- [ ] T062 File the backend follow-ups: **OPEN-6** (select the branch columns or stop emitting them), **OPEN-7** (read path for trading hours and owners), **OPEN-8** (the inert slots-required check), **OPEN-14** (implement or remove the three discarded filters).
- [ ] T063 Confirm the deferred and excluded scope is genuinely absent: no `toggle-is-active` call for branches (**R-105**), no `createdBetween`/`createdBy`/`updatedBy` param constructed anywhere (**B-004**), and no editable control bound to a read-only address field (**A-006**).
- [ ] T064 Run `npm test`, `npm run build` and `npm run gen:types:check`. All three must pass; `gen:types:check` should be a no-op.
- [ ] T065 Walk [quickstart.md](./quickstart.md) end to end, including its section 9 regression pass, and tick its definition-of-done list.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Phase 1. **Blocks every user story.** T008→T009→T010 is strictly sequential; T011→T012 likewise.
- **US1 (Phase 3)**: depends on Phase 2. No dependency on other stories.
- **US2 (Phase 4)**: depends on Phase 2; T027 attaches delete to US1's screens, so US1 should land first in a single-developer sequence.
- **US7 (Phase 5)**: verification phase — run after US1 + US2, re-run after US3–US6.
- **US3 (Phase 6)**: depends on Phase 2 and on `TenantBranchesApiService`; T034 modifies the existing tenant detail screen.
- **US4 (Phase 7)** and **US5 (Phase 8)**: depend on Phase 2 only. Independent of the branch stories entirely — they touch `features/tenants/` and `shared/`.
- **US6 (Phase 9)**: depends on Phase 2; attaches to US1's list toolbar.
- **Polish (Phase 10)**: depends on all desired stories.

### Parallel Opportunities

- **Phase 1**: T001–T007 all `[P]` — seven independent new files.
- **Phase 2**: T013 and T016 `[P]`. The two test→implement pairs are internally sequential but independent of each other.
- **Phase 3**: T017, T018, T019 all `[P]`.
- **Phase 4**: T023, T024, T025 all `[P]`.
- **Phase 5**: T028, T029, T030 all `[P]`.
- **Phase 7 / Phase 8**: T037/T038 and T043/T044/T045 all `[P]`.
- **Phase 10**: T054–T061 all `[P]`; T064 and T065 run last.
- **Across stories**: **US4 and US5 are fully independent of US1–US3 and US6** — they share no files. With two developers, one can take the entire branches track (US1, US2, US3, US6) while the other takes the tenant-editors track (US4, US5) as soon as Phase 2 lands.

---

## Parallel Example: Phase 1

```bash
Task: "Create src/app/domain/models/tenant-branch.model.ts"
Task: "Create src/app/domain/models/working-hours.model.ts"
Task: "Create src/app/domain/models/tenant-admin.model.ts"
Task: "Create src/app/features/tenant-branches/tenant-branches.permissions.ts"
Task: "Create src/app/features/tenant-branches/models/tenant-branch-filters.model.ts"
Task: "Create src/app/features/tenant-branches/models/tenant-branch-payload.model.ts"
Task: "Add validateTenantBranchImportFile to src/app/shared/validators/tenant.validators.ts"
```

## Parallel Example: the two independent tracks

```bash
# Developer A — branches track
Task: "Phase 3 (US1) → Phase 4 (US2) → Phase 6 (US3) → Phase 9 (US6)"

# Developer B — tenant editors track
Task: "Phase 7 (US4) → Phase 8 (US5)"
```

---

## Implementation Strategy

### MVP (User Story 1 only)

1. Phase 1 → Phase 2 → Phase 3.
2. **Stop and validate**: browse, filter by tenant, page, open a branch.
3. Demoable: the cross-tenant branch list, and the owning-tenant pattern every later cross-tenant feature clones.

### Incremental Delivery

1. Setup + Foundational → foundation ready, filter-bar can do remote pickers.
2. **+ US1** → cross-tenant list and detail → **MVP**.
3. **+ US2** → full branch CRUD → the shippable branch slice.
4. **+ US7** → verified safe for partial grants. **Releasable here.**
5. **+ US3** → tabs on tenant detail; also unblocks feature 005's Admins tab.
6. **+ US4, US5** → decision **D-003**'s scope delivered.
7. **+ US6** → bulk tooling.
8. Polish.

---

## Notes

- `[P]` = different files, no dependencies on incomplete tasks.
- Verify each test fails before writing its implementation.
- Commit after each task or logical group.
- **Accepted test gaps: none.** Any gap found during implementation must be recorded here with reason, risk, owner and follow-up date — an undocumented gap is a constitution violation (Principle II).
- **The two highest-risk errors in this feature**: (1) using an identifier-first path for any of the four action-first or literal-first routes (**R-106**, **R-107**) — T011, T038, T043 and T045 assert all four verbatim; (2) breaking an existing list with the `filter-bar` union change — T010 and T056 are the guards.
