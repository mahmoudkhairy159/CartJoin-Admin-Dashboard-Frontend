---

description: "Task list for Tenancy — Tenants"
---

# Tasks: Tenancy — Tenants

**Input**: Design documents from `/specs/003-tenancy-tenants/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/tenants-api.md](./contracts/tenants-api.md), [quickstart.md](./quickstart.md)

**Tests**: **REQUIRED.** Constitution Principle II mandates coverage at the lowest layer that proves each behaviour, and **SC-015** names the specific suites. Test tasks are written before their implementation tasks and must fail first.

**Organization**: Grouped by user story so each is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US6, US7)
- File paths are exact and relative to the repository root

## Scope note — deferred stories

**User Story 4 (trading hours)** and **User Story 5 (owners)** are deferred under decision **D-001** and have **no tasks**. Their absence is itself a requirement (FR-035, FR-036) and is verified by T041 and T054. Do not add tasks for them.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The typed foundations every later phase imports. No behaviour yet.

- [X] T001 [P] Create `src/app/domain/models/tenant.model.ts` with `Tenant`, `TenantListItem` and `TenantTranslation` per [data-model.md](./data-model.md). `TenantListItem` MUST omit `email`, `phone` and `updated_at` entirely — the platform never populates them (**R-001**). `Tenant` MUST include `translations: TenantTranslation[]` as non-optional (**R-002**) and MUST NOT declare `working_hours`, `working_days`, `day_off`, `owners`, `tenant_admins`, `created_by` or `updated_by`.
- [X] T002 [P] Create `src/app/features/tenants/tenants.permissions.ts` exporting `TENANT_PERMISSIONS` with exactly `show`, `create`, `update`, `destroy`, `export`, `import`, typed `as const satisfies Record<string, PermissionKey>`. Deliberately omit `tenants.act-as` and `tenants.cross-tenant` — this omission is how FR-067 is enforced. Mirror `src/app/features/admins/admins.permissions.ts`.
- [X] T003 [P] Create `src/app/features/tenants/models/tenant-filters.model.ts` with `TenantListQuery` (extending `ListQuery`) and the `FilterSpec` for exactly `search`, `type`, `isActive`. No `sort`, no `tenantId`. Mirror `src/app/features/admins/models/admin-filters.model.ts`.
- [X] T004 [P] Create `src/app/features/tenants/models/tenant-payload.model.ts` with `TenantCreatePayload` and `TenantUpdatePayload`. `TenantUpdatePayload` MUST NOT declare `code` (FR-021).
- [X] T005 [P] Add `validateTenantImportFile` to `src/app/shared/validators/` (new file `tenant.validators.ts`) accepting `xlsx`/`xls`/`csv` up to 10,485,760 bytes, plus `TENANT_LOGO_MAX_BYTES = 15_360_000` and its accepted mime list. Export the logo limit as a named constant so the form cannot silently inherit the admin avatar's 5,120,000.

**Checkpoint**: Types and constants compile. Nothing is wired yet.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The API service, routes and navigation every user story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 Write `src/app/features/tenants/services/tenants-api.service.spec.ts` asserting path **and verb** for every method against [contracts/tenants-api.md](./contracts/tenants-api.md). Must cover: `toggleActive` issues **`PUT`** to `/tenants/{id}/toggle-is-active` (not `PATCH`, not `POST`); an image-bearing `update` issues `POST` to `/tenants/{id}` with `_method=PUT` in the body; a plain `update` issues `PUT`; `code` is absent from the update body even when present on the input; `isActive` serializes as `1`/`0`; `list` sends `per_page` snake_case and `search`/`type`/`isActive` camelCase and omits empty values; `list` sends no `sortBy`/`sortDirection`; `startExport` carries the current filters; `listDropdown` hits `/tenants/list-dropdown`. Tests MUST fail at this point.
- [X] T007 Implement `src/app/features/tenants/services/tenants-api.service.ts` extending `CrudApiService<Tenant, number, TenantListItem>`, constructed with `super(api, 'tenants', { toggleActiveVerb: 'PUT', importFileValidator: validateTenantImportFile })`. Override `list()` to map `TenantListQuery` through a `toTenantQueryRecord()` helper, override `startExport()` to carry filters, and override `update()` to branch to `updateMultipart()` when the payload holds a `File` and to strip `code`. Mirror `src/app/features/admins/services/admins-api.service.ts`. T006 must now pass.
- [X] T008 [P] Create `src/app/features/tenants/tenants.routes.ts` using `createCrudRoutes({ namespace: 'tenants', permissions: TENANT_PERMISSIONS, loaders: { list, form, detail } })` from `src/app/shared/utils/crud-routes.ts`. Four lazy routes only — no working-hours or owners route (**D-001**).
- [X] T009 Register the `tenants` route in `src/app/app.routes.ts` under the dashboard layout, guarded by `permissionGuard` with `data: { permission: TENANT_PERMISSIONS.show, title: 'tenants.title', breadcrumb: 'tenants.title' }`. Mirror the existing `admins` entry.
- [X] T010 Add a **Tenancy** group to `src/app/layout/navigation/nav.config.ts` containing a single `Tenants` child (`route: '/tenants'`, `permission: TENANT_PERMISSIONS.show`, icon `ri-store-2-line`), in `MAIN_SECTION` after Administration.
- [X] T011 [P] Add the `tenants` subtree plus `nav.tenancy` and `nav.tenants` to `public/i18n/en.json` and `public/i18n/ar.json`, covering `title`, `list.*`, `detail.*`, `form.*`, `filters.*`, `actions.*`, `delete.*` (including the typed-name prompt), `states.*`, and `type.*` labels for all six `TenantTypeEnum` values. Both files must have identical key sets.

**Checkpoint**: Navigating to `/tenants` resolves and is permission-guarded. Screens are still empty shells.

---

## Phase 3: User Story 1 — Find and review tenants (Priority: P1) 🎯 MVP

**Goal**: A permission-holding operator can browse, filter and page the tenant population and open any tenant's detail screen.

**Independent Test**: Sign in with `tenants.show`, browse the list, apply each of the three filters individually and together, reload to confirm they persist, page forward and back, and open a detail screen. Delivers value with every form absent.

### Tests for User Story 1 ⚠️

- [X] T012 [P] [US1] Write `src/app/features/tenants/pages/tenant-list/tenant-list.component.spec.ts` covering: loading, empty, filtered-empty (distinct from empty), error-with-retry, out-of-range-page recovery; the three filters round-tripping through the URL with a page reset on change; `users_count` rendered but **not** sortable; and — as the **R-001** regression guard — that **no email or phone column is rendered**. Tests MUST fail.
- [X] T013 [P] [US1] Write `src/app/features/tenants/pages/tenant-detail/tenant-detail.component.spec.ts` covering: identity, contact details, type, active state, user count and both timestamps rendered from the detail payload; a 404 rendering the not-found state without signing out; and — as the FR-036 regression guard — that **no trading-hours or owners section or link is rendered**. Tests MUST fail.

### Implementation for User Story 1

- [X] T014 [P] [US1] Create `src/app/features/tenants/pages/tenant-list/tenant-list-view.ts` projecting columns and row actions: identity (logo-or-initials via `user-info` + `person-initials`), code, type chip, active chip, `users_count`, `created_at`. No phone or email column (**R-001**, FR-012). Mirror `admin-list-view.ts`.
- [X] T015 [US1] Implement `src/app/features/tenants/pages/tenant-list/tenant-list.component.ts` using `ListPageController` (`src/app/shared/utils/list-page.ts`), `filter-bar` and `data-table`. Wire the three filters, server-side paging from `Paginated<T>`, and all five states. `changeDetection: OnPush`. Mirror `admin-list.component.ts`. T012 must now pass.
- [X] T016 [US1] Implement `src/app/features/tenants/pages/tenant-detail/tenant-detail.component.ts` using `entity-card`, `status-chip` and `not-found-state`. Render phone inside `<bdi dir="ltr">` (FR-014). Render **no** trading-hours or owners panel (FR-018, FR-036). `changeDetection: OnPush`. T013 must now pass.
- [X] T017 [US1] Add a translated hint on the list's search field noting that search also matches email and phone, since neither is a visible column (**R-001**). Update `public/i18n/{en,ar}.json`.

**Checkpoint**: The list and detail screens are fully functional and independently demoable. This is the MVP.

---

## Phase 4: User Story 2 — Create and maintain a tenant (Priority: P1)

**Goal**: An operator can create, edit and delete tenants, with server validation mapped to individual fields and deletion guarded by a typed-name confirmation.

**Independent Test**: Create a tenant with both locale names and no logo, create a second with a logo, edit one without touching the logo, trigger a duplicate-phone failure and confirm it lands on the phone field, and delete a tenant by typing its name.

### Tests for User Story 2 ⚠️

- [X] T018 [P] [US2] Write `src/app/features/tenants/pages/tenant-form/tenant-form.component.spec.ts` covering: per-locale name validation for `en` and `ar`; `code` present in create mode and **absent** in edit mode; the edit form pre-filled from `translations` (**R-002**); phone rejected client-side unless it matches `^\+\d{10,15}$`; **logo preflight rejecting at 15,360,001 bytes and accepting at 15,360,000** — explicitly asserting the limit is not the admin avatar's 5,120,000; 422 mapping onto `phone`, `email`, `type` and `{locale}.name`; unsaved-changes reporting. Tests MUST fail.
- [X] T019 [P] [US2] Extend `tenant-list.component.spec.ts` and `tenant-detail.component.spec.ts` with delete coverage: the confirm action is **not** dispatched while the typed value differs from the tenant name (including a trailing-space near-match), and **is** dispatched on an exact match. Tests MUST fail.

### Implementation for User Story 2

- [X] T020 [P] [US2] Create `src/app/features/tenants/pages/tenant-form/tenant-form-payload.ts` mapping the form model to `TenantCreatePayload` / `TenantUpdatePayload`, stripping `code` on update (FR-021) and emitting `is_active` as `0|1`. Mirror `admin-form-payload.ts`.
- [X] T021 [US2] Implement `src/app/features/tenants/pages/tenant-form/tenant-form.component.ts` serving both create and edit, using `translatable-input` for the per-locale names, `avatar-field` for the logo (bound to `TENANT_LOGO_MAX_BYTES`), Material selects for type and active state, and `form-errors` + `focus-first-invalid` for 422 mapping. Pre-fill edit from `translations`. Report unsaved changes for `unsavedChangesGuard`. `changeDetection: OnPush`. T018 must now pass.
- [X] T022 [US2] Wire the delete action on both the list row and the detail screen through `TypeToConfirmDialogComponent` with `expectedValue` set to the tenant's displayed name, and copy stating the deletion is irreversible and that no safeguard applies to the tenant's users, branches or administrators (FR-030, **D-002**). Refresh the list after success. T019 must now pass.

**Checkpoint**: Full CRUD works. Stories 1 and 2 together are a shippable tenancy slice.

---

## Phase 5: User Story 7 — Permission-aware navigation and actions (Priority: P1)

**Goal**: An operator is never shown a control their grant would refuse.

**Independent Test**: Sign in as a `tenants.show`-only operator and confirm no mutating control is reachable anywhere; sign in fully privileged and confirm every control appears.

**Note**: Gating is applied inline as each control is built in Phases 3, 4, 6 and 7. This phase verifies it as a whole rather than adding it late.

### Tests for User Story 7 ⚠️

- [X] T023 [P] [US7] Extend `tenant-list.component.spec.ts` with gating coverage: with only `tenants.show`, the create, edit, delete, state-switch, export and import controls are all absent; with each permission granted individually, only its control appears.
- [X] T024 [P] [US7] Extend `tenant-detail.component.spec.ts` with the same per-permission gating coverage for the detail screen's action set.
- [X] T025 [P] [US7] Add `src/app/features/tenants/tenants.routes.spec.ts` asserting all four routes carry `permissionGuard` with the correct key and that both form routes carry `unsavedChangesGuard`.

### Implementation for User Story 7

- [X] T026 [US7] Audit every control across the list, detail and form for an `*appHasPermission` gate using a key from `TENANT_PERMISSIONS`. Confirm no control references `tenants.act-as` or `tenants.cross-tenant` (FR-067). Confirm the state switch, working-hours and owners actions would all share `tenants.update` (FR-003) — only the state switch exists.
- [X] T027 [US7] Verify the Tenancy nav group is hidden when the operator holds no `tenants.*` view permission, and that a direct visit to `/tenants/new` without `tenants.create` is refused **without** ending the session (FR-004). T023–T025 must now pass.

**Checkpoint**: The feature is safe to expose to operators with partial grants.

---

## Phase 6: User Story 3 — Switch a tenant's active state (Priority: P2)

**Goal**: An operator can suspend or restore a tenant from the list or detail screen, behind a confirmation.

**Independent Test**: Flip a tenant to inactive from the list, confirm the row and detail agree, flip it back, and confirm a refused flip leaves the displayed state unchanged.

### Tests for User Story 3 ⚠️

- [X] T028 [P] [US3] Extend `tenant-list.component.spec.ts` and `tenant-detail.component.spec.ts` with state-flip coverage: a confirmation naming the tenant and its resulting state is shown; dismissing sends no request; the displayed state does **not** change until the response resolves; a refusal retains the prior state and surfaces the message; the control is disabled while in flight; the control is absent without `tenants.update`. Tests MUST fail.

### Implementation for User Story 3

- [X] T029 [US3] Wire the active-state control on the list row and detail screen through `confirm-dialog` / `confirm-action` to `TenantsApiService.toggleActive()`. Disable while in flight, apply the new state only on success, and retain the prior state on failure (FR-031–FR-034). T028 must now pass.

**Checkpoint**: Routine suspension no longer requires a form round-trip.

---

## Phase 7: User Story 6 — Export and import in bulk (Priority: P3)

**Goal**: An operator can export the filtered tenant list and import tenants from a spreadsheet.

**Independent Test**: Apply a filter, export, watch it complete, download it. Export a zero-match filter and confirm no polling starts. Run a dry-run validation and then a real import.

### Tests for User Story 6 ⚠️

- [X] T030 [P] [US6] Extend `tenants-api.service.spec.ts` with job coverage: `startExport` carries the current filters; a zero-match `400` (`no_tenants_found`) surfaces the message and starts **no** polling; job status parses from the `TenantExportJobStatus` **name** string; `startImport` and `startImportValidation` reject an oversized or wrong-type file before any request. Tests MUST fail.
- [X] T031 [P] [US6] Extend `tenant-list.component.spec.ts` with toolbar coverage: export phases (`starting` → `polling` → `ready`, plus `failed`, `expired` → re-run with no download link, and poll-budget exhaustion → manual re-check); polling stops on any terminal state and on component destroy; the real import reports background acceptance and shows no progress. Tests MUST fail.

### Implementation for User Story 6

- [X] T032 [US6] Wire `export-button` on the list toolbar to `TenantsApiService.startExport/exportStatus/downloadExport` via `core/api/export-job.service`, passing the current filter state. Ensure teardown on destroy (FR-052, Principle IV).
- [X] T033 [US6] Wire `import-dialog` on the list toolbar to `startImport` and `startImportValidation`, enforcing `validateTenantImportFile` before upload and exposing `chunk_size` (10–1000) and `override`. Present the real import as background-accepted with no progress (FR-055). Render the validation preview defensively (FR-054). T030–T031 must now pass.

**Checkpoint**: All in-scope user stories complete.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T034 [P] Verify every user-visible string in the feature resolves from `public/i18n/{en,ar}.json` with no untranslated key rendered, and that both files have identical key sets (FR-064, SC-010).
- [ ] T035 [P] Visual verification of the list, detail and form in light, dark, LTR and RTL, at desktop and narrow widths. Confirm the list becomes stacked cards under 768px and that the detail screen's phone reads left-to-right in RTL. Record the verification note required by the constitution's Development Workflow (FR-058, SC-011).
  - **Status: pending manual pass.** Requires `ng serve` against a live backend; not runnable in this session. Static RTL groundwork verified: logical CSS properties throughout, phone wrapped in `<bdi dir="ltr">`, translatable-input renders per-locale `dir`. The constitution's visual-verification note is owed before merge.
- [X] T036 [P] Confirm no new file was added under `src/app/shared/components/` — the plan's central claim (**R-004**). If one was needed, it is a signal the Admins blueprint diverged and must be recorded as a constitution exception with rationale and screenshots.
- [X] T037 [P] Confirm every subscription, poll and timer introduced by the feature has explicit teardown (FR-068, Principle IV).
- [X] T038 [P] Confirm no request from this feature carries an `X-Tenant-ID` header and no payload or filter carries a `tenant_id` field (FR-065, SC-014, Principle V).
- [X] T039 [P] Update `admin-dashboard-frontend-documentation/features/tenants.md` to record **R-001** (list returns no `email`/`phone`/`updated_at`), **R-002** (`translations` always arrives, so the edit form pre-fills), and the **D-001** deferral of the working-hours and owners editors. The existing doc currently claims the list carries email and phone — correct it.
- [X] T040 File the backend follow-ups recorded in the spec: **D-001** (eager-load working hours and owners on tenant detail; add an owner flag to the administrator record), **D-002** (dependent-record check on tenant delete), **OPEN-5** (add `email`/`phone`/`updated_at` to `indexSelected()` or stop emitting them), and **OPEN-4** (trading-hours range validation, dormant).
- [X] T041 Confirm the deferred scope is genuinely absent: no trading-hours or owners editor exists, no such panel or link appears on the detail screen, and no code path can issue a request to `/tenants/update-working-hours/{id}` or `/tenants/update-owners/{id}` (FR-035, FR-036, SC-008).
- [X] T042 Run `npm test`, `npm run build` and `npm run gen:types:check`. All three must pass. `gen:types:check` should be a no-op (**R-009**) — drift means the backend changed and enums need regenerating before merge.
- [ ] T043 Walk [quickstart.md](./quickstart.md) end to end, including its four "must be absent" checks, and tick its definition-of-done list.
  - **Status: partially verified.** Automated checks done (`npm test` 452/452, `npm run build`, `npm run gen:types:check` all pass; the four must-be-absent checks confirmed by code audit in T041). The seven manual sections require a live backend with seeded tenants and two operator accounts — remaining for the developer.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Phase 1. **Blocks every user story.**
- **US1 (Phase 3)**: Depends on Phase 2. No dependency on other stories.
- **US2 (Phase 4)**: Depends on Phase 2. T022's delete action attaches to the list and detail screens from US1, so US1 should land first in a single-developer sequence.
- **US7 (Phase 5)**: Verification phase — depends on whichever stories have been built. Run it after US1 + US2; re-run after US3 and US6.
- **US3 (Phase 6)**: Depends on Phase 2; attaches to US1's screens.
- **US6 (Phase 7)**: Depends on Phase 2; attaches to US1's list toolbar.
- **Polish (Phase 8)**: Depends on all desired stories.

### Within Each User Story

Tests are written and failing before implementation. Models → view projections → components → wiring.

### Parallel Opportunities

- **Phase 1**: T001–T005 are all `[P]` — five independent new files.
- **Phase 2**: T008 and T011 are `[P]`. T006 → T007 is strictly sequential (test then implement). T009 and T010 both follow T008.
- **Phase 3**: T012 and T013 are `[P]`; T014 is `[P]` against them.
- **Phase 4**: T018, T019 and T020 are `[P]`.
- **Phase 5**: T023, T024 and T025 are `[P]`.
- **Phase 7**: T030 and T031 are `[P]`.
- **Phase 8**: T034–T039 are all `[P]`; T042 and T043 run last.
- **Across stories**: once Phase 2 is done, US3 (Phase 6) and US6 (Phase 7) touch disjoint parts of the list toolbar and row actions and can be built in parallel with US2 by separate developers.

---

## Parallel Example: Phase 1

```bash
Task: "Create src/app/domain/models/tenant.model.ts"
Task: "Create src/app/features/tenants/tenants.permissions.ts"
Task: "Create src/app/features/tenants/models/tenant-filters.model.ts"
Task: "Create src/app/features/tenants/models/tenant-payload.model.ts"
Task: "Create src/app/shared/validators/tenant.validators.ts"
```

## Parallel Example: User Story 1 tests

```bash
Task: "Write tenant-list.component.spec.ts covering all five states and the no-email-column guard"
Task: "Write tenant-detail.component.spec.ts covering the not-found path and the no-owners-panel guard"
```

---

## Implementation Strategy

### MVP (User Story 1 only)

1. Phase 1 → Phase 2 → Phase 3.
2. **Stop and validate**: browse, filter, page, open a detail screen.
3. Demoable: operators can see and search the tenant population, and the application-wide tenant picker source (FR-066) is live.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. **+ US1** → list and detail → **MVP**.
3. **+ US2** → full CRUD → the shippable tenancy slice.
4. **+ US7** → verified safe for partial grants.
5. **+ US3** → routine suspension.
6. **+ US6** → bulk tooling.
7. Polish.

Stop after step 4 and the feature is releasable; steps 5–6 are additive efficiency work.

---

## Notes

- `[P]` = different files, no dependencies on incomplete tasks.
- Verify each test fails before writing its implementation.
- Commit after each task or logical group.
- **Accepted test gaps: none.** Any gap discovered during implementation must be recorded here with reason, risk, owner and follow-up date — an undocumented gap is a constitution violation (Principle II), not a backlog item.
- The single highest-risk error in this feature is reusing the admin avatar's 5,120,000-byte limit for the tenant logo, whose limit is 15,360,000. T005 isolates it in a named constant and T018 asserts both sides of the boundary.
