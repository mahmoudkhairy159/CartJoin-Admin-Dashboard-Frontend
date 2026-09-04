---
description: 'Task list for Admin Authentication & Application Foundation'
---

# Tasks: Admin Authentication & Application Foundation

**Input**: Design documents from `/specs/001-admin-auth/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: Test tasks ARE included. Constitution v1.1.0 Principle II makes them mandatory — every service, guard, interceptor and validator needs unit tests, and every screen needs component tests. [`contracts/ui-contracts.md` §7](./contracts/ui-contracts.md) enumerates the required coverage.

**Organization**: Grouped by user story so each is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete work)
- **[Story]**: Which user story the task serves (US1–US6)
- Exact file paths are given in every task

## Path Conventions

Single-project Angular SPA. All source under `src/` at the repository root, per [plan.md](./plan.md) → Project Structure. Tests live beside their subject as `*.spec.ts` (Angular convention, already used by the scaffold).

**Package manager is npm** — the project pins `npm@11.16.0`. Do not use Bun here.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Convert the scaffold into the project the feature needs — browser-only, strict, themed.

**⚠️ Order matters**: T005 (strict) before any new code; T002 (budgets) before T007 (Material) or the next build fails.

- [x] T001 Delete the SSR entry points `src/main.server.ts`, `src/server.ts`, `src/app/app.config.server.ts`, `src/app/app.routes.server.ts`
- [x] T002 In `angular.json`, remove `server`, `outputMode` and `ssr` from build options; change `styles` to `src/styles.scss`; raise production budgets to initial 700 kB warning / 1.5 MB error and `anyComponentStyle` 8 kB / 16 kB (research R10)
- [x] T003 In `package.json`, remove `@angular/ssr`, `@angular/platform-server`, `express`, `@types/express` and the `serve:ssr:*` script, then run `npm install`
- [x] T004 Remove `provideClientHydration()` and its import from `src/app/app.config.ts`
- [x] T005 Enable `"strict": true`, `"noUncheckedIndexedAccess": true` and `angularCompilerOptions.strictTemplates` in `tsconfig.json` (research R3 — this must precede all new code)
- [x] T006 Add `paths` aliases `@core/*`, `@shared/*`, `@features/*`, `@domain/*`, `@layout/*` to `tsconfig.json`
- [x] T007 Install `@angular/material@^22.1.2`, `@angular/cdk@^22.1.2` and `sass` (research R1 — CDK version must match Material exactly)
- [x] T008 [P] Install `@ngx-translate/core@^18`, `@ngx-translate/http-loader` and `remixicon` (research R2)
- [x] T009 Rename `src/styles.css` to `src/styles.scss` and configure the M3 theme with `mat.theme()` per [plan.md](./plan.md)
- [x] T010 [P] Create `src/styles/_tokens.scss` with the ported palette, typography, spacing, radius and shadow custom properties
- [x] T011 [P] Create `src/styles/_utilities.scss`, `src/styles/_form.scss`, `src/styles/_ui-kit.scss` and `src/styles/_sidebar.scss` as first-party ports (research R12 — never copy the template tree or its demo media)
- [x] T012 [P] Create `src/styles/_rtl.scss` with the right-to-left overrides
- [x] T013 [P] Create `src/environments/environment.ts` and `environment.development.ts` exporting `apiBaseUrl` pointing at `/api/admin/v1`
- [ ] T014 Verify `npm run build` and `npm test` both pass on a themed blank page

**Checkpoint**: Browser-only, strict, themed project that builds and tests clean.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The shared core every user story depends on. Nothing below can start until this completes.

**⚠️ CRITICAL**: No user story work may begin until this phase is done.

### Models and generated-code wiring

- [x] T015 [P] Create `src/app/core/models/api-response.model.ts` with `ApiResponse<T>` where `data` is optional (contract N1)
- [x] T016 [P] Create `src/app/core/models/paginated.model.ts` with `Pagination` and `Paginated<T>`, `from`/`to` typed `number | null`
- [x] T017 [P] Create `src/app/core/models/api-error.model.ts` with `ApiError` including optional `retryAfter`
- [x] T018 [P] Create `src/app/core/models/nav-item.model.ts` per [data-model.md](./data-model.md) → Navigation item
- [x] T019 [P] Create `src/app/domain/models/admin.model.ts` and `role.model.ts` per [data-model.md](./data-model.md), importing `PermissionKey` from the generated `@core/authorization/permission-keys`

### HTTP core

- [x] T020 Create `src/app/core/api/api-client.service.ts` unwrapping the envelope, normalizing `data.data[]` and `data.items[]` to `Paginated.items`, and tolerating absent `data` ([contracts/envelope-and-errors.md](./contracts/envelope-and-errors.md) §1)
- [x] T021 Write `src/app/core/api/api-client.service.spec.ts` covering all five `ApiClient` obligations including the `items[]` outlier and the message-only response
- [x] T022 [P] Create `src/app/core/api/query-params.util.ts` serializing filters and dropping `null`, `''` and `undefined`, with `query-params.util.spec.ts`
- [x] T023 [P] Create the abstract `src/app/core/api/crud-api.service.ts` base per [plan.md](./plan.md) (unused by this feature; inherited by Phase 4 features)

### Storage and session state

- [x] T024 Create `src/app/core/auth/token.storage.ts` as the sole session-storage touchpoint, with `token.storage.spec.ts`
- [x] T025 [P] Create `src/app/core/preferences/preference.storage.ts` under a `ui.*` namespace, surviving sign-out (research R6), with its spec
- [x] T026 Create `src/app/core/auth/session.store.ts` holding signals for credential, expiry and administrator; identity in memory only

### Authorization

- [x] T027 Create `src/app/core/authorization/permission.service.ts` implementing the rule in [data-model.md](./data-model.md) → Role
- [x] T028 Write `src/app/core/authorization/permission.service.spec.ts`: type `1` grants keys absent from `permissions`; type `2` respects the list; `null` grants nothing; multi-segment keys match whole and are never parsed
- [x] T029 [P] Create `src/app/core/authorization/has-permission.directive.ts` (`*appHasPermission`) with its spec

### Interceptors

- [x] T030 Create `src/app/core/interceptors/auth-token.interceptor.ts` attaching the bearer credential and skipping the five unauthenticated auth paths ([contracts/envelope-and-errors.md](./contracts/envelope-and-errors.md) §4), with its spec
- [x] T031 [P] Create `src/app/core/interceptors/locale.interceptor.ts` sending `Accept-Language`, with its spec
- [x] T032 [P] Create `src/app/core/loading/loading.service.ts` and `src/app/core/interceptors/loading.interceptor.ts` with a context token for opt-out, with specs
- [x] T033 Create `src/app/core/interceptors/error.interceptor.ts` mapping all three failure shapes by HTTP status and reading `Retry-After` ([contracts/envelope-and-errors.md](./contracts/envelope-and-errors.md) §2–3)
- [x] T034 Write `src/app/core/interceptors/error.interceptor.spec.ts`: application error, validation body with **no `success` key**, throttle body with **no envelope**, and network failure all map correctly; 403 and 404 do not clear the session
- [x] T035 Register the interceptor chain in `src/app/app.config.ts` in the fixed order `auth-token → locale → loading → error`

### Cross-cutting services

- [x] T036 [P] Create `src/app/core/notifications/toast.service.ts` wrapping `MatSnackBar` with CDK `LiveAnnouncer` (research R9), with its spec
- [x] T037 [P] Create `src/app/core/errors/global-error-handler.ts` and register it in `src/app/app.config.ts`
- [x] T038 Create `src/app/core/i18n/i18n.service.ts` and `src/app/core/i18n/direction.service.ts` deriving direction from language, with specs
- [x] T039 [P] Create `public/i18n/en.json` and `public/i18n/ar.json` with the keys this feature needs, and configure the translate loader in `src/app/app.config.ts`

### Shared validators and components

- [x] T040 [P] Create `src/app/shared/validators/password-policy.validator.ts` returning per-rule results (min 8, max 256, lower, upper, digit, symbol, confirmation match) with `password-policy.validator.spec.ts` (contract N10)
- [x] T041 [P] Create `src/app/shared/validators/phone-e164.validator.ts` for `+` then 10–15 digits, with its spec
- [x] T042 [P] Create `src/app/shared/components/confirm-dialog/` per [contracts/ui-contracts.md](./contracts/ui-contracts.md) §4
- [x] T043 [P] Create `src/app/shared/components/empty-state/`, `error-state/` and `skeleton/`
- [x] T044 [P] Create `src/app/shared/components/password-field/` with reveal toggle and policy rule list
- [x] T045 [P] Create `src/app/shared/components/status-chip/` driven by generated enum label maps, never literals

### Guards and routing skeleton

- [x] T046 Create `src/app/core/guards/auth.guard.ts` and `guest.guard.ts` with specs covering allow and deny paths
- [x] T047 [P] Create `src/app/core/guards/permission.guard.ts` reading `route.data.permission`, with its spec (unused by this feature; required by Phase 4)
- [x] T048 [P] Create `src/app/core/guards/unsaved-changes.guard.ts` with its spec
- [x] T049 Create minimal `src/app/layout/auth-layout/` and `src/app/layout/dashboard-layout/` shells — outlet plus placeholders; the rich shell is US5
- [x] T050 [P] Create `src/app/features/not-found/` and `src/app/features/forbidden/` pages
- [x] T051 Wire `src/app/app.routes.ts` with the route map from [contracts/ui-contracts.md](./contracts/ui-contracts.md) §1, every feature area lazily loaded
- [x] T052 Create `src/app/features/auth/services/auth-api.service.ts` typing all 13 operations against [contracts/auth-endpoints.md](./contracts/auth-endpoints.md); components never call `HttpClient`
- [x] T053 Write `src/app/features/auth/services/auth-api.service.spec.ts` asserting each operation's **path, HTTP verb and success status** against the contract, including the `201` responses

**Checkpoint**: Core is testable against a mocked backend. User stories can now proceed.

---

## Phase 3: User Story 1 — Sign in to the admin dashboard (Priority: P1) 🎯 MVP

**Goal**: An administrator signs in, reaches the dashboard, and signs out. Every documented refusal is distinguishable.

**Independent Test**: Against a running backend, sign in with valid credentials, confirm arrival with the correct identity, then sign out and confirm protected pages are unreachable. Walkthroughs A and B in [quickstart.md](./quickstart.md).

### Tests for User Story 1

> Write these first and confirm they fail before implementing.

- [x] T054 [P] [US1] Write `src/app/features/auth/pages/login/login.spec.ts` asserting all five refusals (401 generic, 400 blocked-permanent, 403 inactive, 429 cooldown, 422 field mapping) map to distinct messages
- [x] T055 [P] [US1] Extend `login.spec.ts` with the attempt warning as `login_attempts` approaches 3, and the blocked copy directing to another administrator (contract N3)
- [x] T056 [P] [US1] Write `src/app/features/auth/services/auth.service.spec.ts` for sign-in success storing the credential and identity, and sign-out clearing both

### Implementation for User Story 1

- [x] T057 [US1] Create `src/app/core/auth/auth.service.ts` with `login`, `logout` and `getInfo`, delegating to `AuthApiService`
- [x] T058 [US1] Create `src/app/features/auth/auth.routes.ts` with the `/auth` children behind `guestGuard`
- [x] T059 [US1] Build `src/app/features/auth/pages/login/` — single `identity` field (never labelled "Email"), password field with reveal, submit
- [x] T060 [US1] Implement the refusal presentation in the login page per [contracts/auth-endpoints.md](./contracts/auth-endpoints.md), including `Retry-After` countdown with submit disabled
- [x] T061 [US1] Remove the design reference's registration link, social sign-in buttons and "remember me" — none exists on this guard ([contracts/ui-contracts.md](./contracts/ui-contracts.md) §3)
- [x] T062 [US1] Implement `returnUrl` capture in `auth.guard.ts` and consumption on successful sign-in
- [x] T063 [P] [US1] Build `src/app/features/auth/pages/logout/` performing sign-out then redirecting
- [x] T064 [P] [US1] Build the placeholder `src/app/features/dashboard/` proving the shell and guards, with no functional content
- [x] T065 [US1] Add the `en` and `ar` translation keys for every string introduced by this story to `public/i18n/*.json`

**Checkpoint**: Sign-in and sign-out work end to end. This is a shippable MVP.

---

## Phase 4: User Story 2 — Stay signed in without interruption (Priority: P1)

**Goal**: Session survives reload, renews silently, and incidental errors never eject the administrator.

**Independent Test**: Reload during an active session; force concurrent expiry failures and observe exactly one renewal; trigger 403 and 404 and confirm the session persists. Walkthrough C in [quickstart.md](./quickstart.md).

### Tests for User Story 2

- [x] T066 [P] [US2] Write `src/app/core/auth/refresh.scheduler.spec.ts`: renewal scheduled at expiry minus two minutes, rescheduled on each new credential, cancelled on teardown
- [x] T067 [P] [US2] Write single-flight tests in `error.interceptor.spec.ts`: three concurrent 401s produce exactly one renewal and three single replays
- [x] T068 [P] [US2] Write a test asserting a 401 from `/auth/login` never triggers renewal
- [x] T069 [P] [US2] Write a test asserting a failed replay does not re-trigger renewal (no infinite loop)
- [x] T070 [P] [US2] Write session-restore tests: valid stored credential rehydrates via `get-info`; a failure clears silently with no error toast

### Implementation for User Story 2

- [x] T071 [US2] Create `src/app/core/auth/refresh.scheduler.ts` using `setTimeout` bound to `DestroyRef`, never `setInterval` (research R5)
- [x] T072 [US2] Add `refreshToken()` to `auth.service.ts`, updating only credential and expiry — renewal returns no identity (contract N6)
- [x] T073 [US2] Implement single-flight renewal and one-shot replay in `error.interceptor.ts` per [contracts/envelope-and-errors.md](./contracts/envelope-and-errors.md) §5
- [x] T074 [US2] Implement session restore on application start in `src/app/app.config.ts`, always re-fetching identity via `get-info` (§6)
- [x] T075 [US2] Ensure renewal is cancelled on sign-out, on account closure and on teardown

**Checkpoint**: Sessions are durable. Stories 3–6 can proceed in any order.

---

## Phase 5: User Story 3 — Recover a forgotten password (Priority: P2)

**Goal**: Three-step self-service recovery that never reveals whether an account exists.

**Independent Test**: Run the flow end to end and confirm the new password signs in; confirm an unknown email behaves identically. Walkthrough D in [quickstart.md](./quickstart.md).

### Tests for User Story 3

- [x] T076 [P] [US3] Write `src/app/core/auth/password-recovery.store.spec.ts` covering the state machine in [data-model.md](./data-model.md) and clearing on abandon
- [x] T077 [P] [US3] Write `src/app/core/guards/recovery-step.guard.spec.ts`: missing email redirects from verify; missing verified code redirects from reset
- [x] T078 [P] [US3] Write component tests for each step, including resend (`201`), invalid code (`400`), and identical responses for known and unknown emails

### Implementation for User Story 3

- [x] T079 [US3] Create `src/app/core/auth/password-recovery.store.ts` — in-memory signals only, never storage, never the URL (research R8)
- [x] T080 [US3] Create `src/app/core/guards/recovery-step.guard.ts` enforcing step preconditions
- [x] T081 [P] [US3] Build `src/app/features/auth/pages/forgot-password/` with copy that never states whether an account exists (FR-020)
- [x] T082 [P] [US3] Build `src/app/features/auth/pages/verify-code/` with a resend action, treating any 2xx as success (contract N5)
- [x] T083 [US3] Build `src/app/features/auth/pages/reset-password/` re-submitting the verified code, using `<app-password-field>` to list each unmet rule
- [x] T084 [US3] Register all three routes in `auth.routes.ts` behind `recoveryStepGuard`
- [x] T085 [US3] Add the `en` and `ar` translation keys for this story

**Checkpoint**: Password recovery works end to end.

---

## Phase 6: User Story 4 — Manage my profile and password (Priority: P2)

**Goal**: Self-service account details and password change.

**Independent Test**: Change each field and confirm persistence across reload; change the password and confirm the old one stops working. Walkthrough E in [quickstart.md](./quickstart.md).

### Tests for User Story 4

- [x] T086 [P] [US4] Write `src/app/features/profile/pages/profile/profile.spec.ts`: required-field errors, E.164 phone rule, uniqueness conflicts mapped to `username` and `email`
- [x] T087 [P] [US4] Write a test asserting an oversized or wrong-type avatar is rejected **before any request is issued** (FR-031)
- [x] T088 [P] [US4] Write `change-password.spec.ts` asserting a 401 maps to the `old_password` field, not a generic error
- [x] T089 [P] [US4] Write a test asserting the unsaved-changes guard fires on dirty navigation

### Implementation for User Story 4

- [x] T090 [US4] Create `src/app/features/profile/services/profile-api.service.ts` and `profile.routes.ts`
- [x] T091 [US4] Build `src/app/features/profile/pages/profile/` as a reactive form over the fields in [contracts/auth-endpoints.md](./contracts/auth-endpoints.md), with `phone` required
- [x] T092 [US4] Implement local avatar validation (jpeg/png/jpg/svg, ≤ 5 MB) before upload, and multipart submission only when an avatar is present (contract N8)
- [x] T093 [US4] Wire 422 field mapping and attach `unsavedChangesGuard` to the profile route
- [x] T094 [P] [US4] Build `src/app/features/profile/pages/change-password/` reusing `<app-password-field>`
- [x] T095 [US4] Add the `en` and `ar` translation keys for this story

**Checkpoint**: Profile self-service complete.

---

## Phase 7: User Story 5 — Consistent themed bilingual shell (Priority: P2)

**Goal**: One shell with permission-filtered navigation, full presentation settings, and English/Arabic with RTL.

**Independent Test**: Confirm the shell wraps protected pages only; toggle every presentation option and the language and confirm both persist; confirm a restricted account sees fewer navigation entries. Walkthrough G in [quickstart.md](./quickstart.md).

### Tests for User Story 5

- [x] T096 [P] [US5] Write `src/app/layout/sidebar/sidebar.spec.ts`: a role granting all shows every entry; a restricted role shows only permitted entries; a group with all children filtered is itself hidden
- [x] T097 [P] [US5] Write `src/app/core/preferences/theme.service.spec.ts` asserting each option persists and applies without reload
- [x] T098 [P] [US5] Write a test asserting language and direction can never disagree (direction is derived, not stored)

### Implementation for User Story 5

- [x] T099 [US5] Create `src/app/core/preferences/theme.service.ts` with signals for all seven presentation options, persisted via `PreferenceStorage`
- [x] T100 [US5] Create `src/app/layout/navigation/nav.config.ts` holding the placeholder dashboard entry, shaped for the nine sections Phase 4 will add
- [x] T101 [US5] Build `src/app/layout/sidebar/` data-driven from `NavItem[]` with permission filtering and `aria-current` on the active entry — never hand-written per-entry markup (FR-043)
- [x] T102 [P] [US5] Build `src/app/layout/header/` with the signed-in administrator, language switcher and appearance toggle
- [x] T103 [P] [US5] Build `src/app/layout/footer/`
- [x] T104 [US5] Build `src/app/layout/customizer/` exposing all seven presentation options (FR-044a)
- [x] T105 [US5] Complete `dashboard-layout/` and `auth-layout/` from their T049 stubs, applying theme and direction classes
- [x] T106 [P] [US5] Build `src/app/layout/page-header/` with breadcrumbs from route `data`
- [x] T107 [US5] Implement responsive behavior — sidebar collapses below 1200 px, overlay drawer below 992 px (FR-047)
- [x] T108 [US5] Complete the `ar` dictionary and verify RTL across every screen built so far

**Checkpoint**: The shell every later feature builds into is complete.

---

## Phase 8: User Story 6 — Notification devices and account closure (Priority: P3)

**Goal**: Register this browser for notifications; close the account behind a deliberate gate.

**Independent Test**: Register a device and confirm the count and current-browser status; exercise closure in a disposable environment. Walkthrough F in [quickstart.md](./quickstart.md).

### Tests for User Story 6

- [x] T109 [P] [US6] Write `src/app/features/profile/pages/devices/devices.spec.ts` asserting the count and current-browser status render, and the empty state appears when none are registered
- [x] T110 [P] [US6] Write a test asserting **no token value appears in the rendered output**, whole or truncated (FR-034)
- [x] T111 [P] [US6] Write `src/app/shared/components/type-to-confirm-dialog/type-to-confirm-dialog.spec.ts`: confirm stays disabled until the typed value matches exactly, including near-misses

### Implementation for User Story 6

- [x] T112 [US6] Build `src/app/features/profile/pages/devices/` deriving count and current-browser membership from the flat token array (contract N9), rendering no token values
- [x] T113 [P] [US6] Build `src/app/shared/components/type-to-confirm-dialog/` taking an `expectedValue` and prompt
- [x] T114 [US6] Wire account closure on the profile screen behind the type-to-confirm dialog using the administrator's `username`, stating that closure is not self-reversible (FR-035)
- [x] T115 [US6] Clear the session and cancel the renewal schedule once closure succeeds
- [x] T116 [US6] Add the `en` and `ar` translation keys for this story

**Checkpoint**: All 13 operations are reachable.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [x] T117 Write a contract test asserting **no request from anywhere in the application carries `X-Tenant-ID`** (FR-058, SC-013)
- [x] T118 Verify `npm run gen:types:check` passes and wire it into the pre-merge checks
- [ ] T119 [P] Audit every screen for keyboard operability, visible focus, labels and dialog focus restoration (FR-050, SC-010)
- [ ] T120 [P] Verify contrast ≥ 4.5:1 for body text and chips in both light and dark appearance (SC-009)
- [ ] T121 [P] Re-run quickstart walkthroughs A and D entirely in Arabic RTL (SC-009)
- [x] T122 [P] Confirm no `HttpClient` injection outside `core/api/`, and no storage access outside `token.storage.ts` and `preference.storage.ts` (constitution Principle I)
- [x] T123 [P] Confirm every subscription, timer and listener has explicit teardown (constitution Principle IV)
- [ ] T124 Verify the production build reports the initial bundle within 700 kB / 1.5 MB and that each feature area is a separate lazy chunk (SC-014, FR-053)
- [x] T125 Write `admin-dashboard-frontend-documentation/features/auth.md` recording endpoints, permissions, screens, models and the eleven verified contract constraints (master plan §15)
- [x] T126 Update `admin-dashboard-frontend-documentation/frontend-implementation-plan.md` §8.1 to Material 22.1.x and record the corrected N1–N11 findings against §4 and §6.1
- [ ] T127 Run the full [quickstart.md](./quickstart.md) walkthrough A–H against a live backend

---

## Dependencies

### Phase order

```
Phase 1 Setup ──► Phase 2 Foundational ──┬──► Phase 3 US1 (P1) ──► Phase 4 US2 (P1)
                                          │
                                          ├──► Phase 5 US3 (P2)
                                          ├──► Phase 6 US4 (P2)
                                          ├──► Phase 7 US5 (P2)
                                          └──► Phase 8 US6 (P3)
                                                        │
                                          Phase 9 Polish ◄── all
```

### Story dependencies

| Story | Depends on            | Why                                                         |
| ----- | --------------------- | ----------------------------------------------------------- |
| US1   | Foundational          | Needs the HTTP core, guards, session store and layout stubs |
| US2   | Foundational, **US1** | Renewal and restore only mean something once sign-in exists |
| US3   | Foundational          | Independent of US1 — recovery is reachable while signed out |
| US4   | Foundational, US1     | Requires an authenticated session                           |
| US5   | Foundational          | Independent; enriches the T049 layout stubs                 |
| US6   | Foundational, US4     | Lives on the profile surface                                |

US3, US4, US5 and US6 have no dependency on each other and can be built in parallel by different people once US1 lands.

### Critical ordering within Phase 1

- **T005 before all new code** — enabling strict later means revisiting every file (research R3)
- **T002 before T007** — Material lands over the default 500 kB budget and the build fails (research R10)
- **T003 after T001** — remove the files before the dependencies that serve them

---

## Parallel execution examples

**Phase 1** — after T009, these are independent files:

```
T010 _tokens.scss   T011 _utilities/_form/_ui-kit/_sidebar   T012 _rtl.scss   T013 environments
```

**Phase 2** — the model tasks touch five separate files:

```
T015 api-response   T016 paginated   T017 api-error   T018 nav-item   T019 admin + role
```

then, once models exist:

```
T022 query-params   T023 crud-api base   T025 preference.storage
T029 has-permission directive   T031 locale interceptor   T032 loading
T036 toast   T037 error handler   T039 dictionaries
T040 password validator   T041 phone validator   T042–T045 shared components
```

**Phase 7** — independent layout pieces:

```
T102 header   T103 footer   T106 page-header
```

**Phase 9** — every audit task is independent:

```
T119 a11y   T120 contrast   T121 Arabic RTL   T122 layering   T123 teardown
```

---

## Implementation strategy

### MVP

**Phase 1 + Phase 2 + Phase 3 (US1)** — T001–T065. An administrator can sign in, land on a themed placeholder dashboard, and sign out, with every documented refusal handled correctly. This is demonstrable and shippable on its own.

### Incremental delivery

1. **MVP** — sign in and out (US1)
2. **+ US2** — durable sessions; the pair of P1 stories is the point at which daily use becomes realistic
3. **+ US5** — the real shell, which every later feature builds into; worth pulling forward if Phase 4 work is about to start
4. **+ US3, US4** — self-service recovery and profile
5. **+ US6** — devices and closure
6. **Polish** — audits, documentation, live walkthrough

### Notes

- 127 tasks; 63 marked `[P]`. 53 setup/foundational, 63 across the six stories, 11 polish.
- Test tasks precede implementation within each story and are expected to fail first.
- Two tasks (T125, T126) correct upstream documentation: the master plan's Material version is stale, and its §4/§6.1 contract descriptions are wrong on eleven verified points.
- Do not run `npm run build` or `npm start` unless explicitly asked — per the project's standing instruction, build and dev-server commands are run on request only.
