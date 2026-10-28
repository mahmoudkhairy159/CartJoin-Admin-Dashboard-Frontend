# Implementation Plan: Admin Authentication & Application Foundation

**Branch**: `001-admin-auth` | **Date**: 2026-08-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-admin-auth/spec.md`

## Summary

Deliver the Platform Admin authentication surface together with the project foundation it requires:
strip server-side rendering from the scaffold, establish the styling and Material baseline, build the
single HTTP/session/authorization core every later feature will reuse, port the application shell,
and implement all 13 authentication and account operations against the `admin-api` guard.

The technical approach is a browser-only, zoneless Angular 22 SPA. State is held in signals; RxJS
appears only at the HTTP boundary. Every server call passes through one `ApiClient` beneath typed
feature services — components never inject `HttpClient`. Authorization is presentation-only, driven
by the committed generated permission catalogue. The distinguishing work is not the screens but the
error and session semantics: eleven verified backend behaviors (spec §External Contract Constraints)
diverge from the backend's own documentation, three of them changing what the administrator sees.

## Technical Context

**Language/Version**: TypeScript 6.0, Angular 22.1 (standalone, zoneless, `bootstrapApplication`)

**Primary Dependencies**: `@angular/material` + `@angular/cdk` 22.1.x (M3 `mat.theme()`), `sass`,
`@ngx-translate/core` v18 + `@ngx-translate/http-loader`, `remixicon`. RxJS 7.8 (HTTP boundary only).

**Storage**: Browser `localStorage`, split across two single-purpose modules — session credential in
`token.storage.ts`, presentation and language preferences in `preference.storage.ts`. No client
database.

**Testing**: Vitest 4 via `@angular/build:unit-test`, `TestBed`, `provideHttpClientTesting`, jsdom 28

**Target Platform**: Evergreen desktop and mobile browsers; no server runtime after SSR removal

**Project Type**: Single-page web application (frontend only; the Laravel backend is a separate repo)

**Performance Goals**: Sign-in to dashboard under 10 s from cold load (SC-001); silent renewal with
zero visible interruption (SC-005); feature areas fetched only on first visit (FR-053)

**Constraints**: Initial bundle ≤ 700 kB warning / 1.5 MB error (SC-014); no `X-Tenant-ID` header
anywhere (FR-058, SC-013); no `HttpClient` in components (FR-054); generated permission keys and enum
values only, never literals (FR-057); English and Arabic with full RTL (FR-045, SC-009)

**Scale/Scope**: One actor (platform administrator). 13 endpoints, ~11 routes, ~10 screens. Foundation
sized for the 58 feature areas and 377 endpoints that follow, none of which are in this feature.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design._

Assessed against `.specify/memory/constitution.md` v1.1.0.

| Principle                              | Gate                                                                                                                                                                                                                                                             | Pre-Phase-0                                                                                                                                                                                                   | Post-Phase-1                                                                                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **I. Code Quality Is Explicit**        | Components delegate to services extending the shared API layer; no `HttpClient` in components; no storage access outside the designated modules; no `any` in exported signatures; no hand-written enum values or permission keys; no arithmetic on money strings | ✅ FR-054, FR-057, FR-017 encode this. **R3 found `strict` missing from every tsconfig** — remediated as the first Phase 0 task, so the ban on `any` and on silencing non-null assertions becomes enforceable | ✅ Contracts define one `ApiClient` + `CrudApiService` base; `TokenStorage` and `PreferenceStorage` are the only storage touchpoints; no money handling in this feature |
| **II. Tests Define Expected Behavior** | Unit tests for every service, guard, interceptor, validator; component tests for every list and form screen; failing test first where behavior is knowable; gaps documented with owner and date                                                                  | ✅ Spec's acceptance scenarios are directly translatable; §12.2 of the master plan enumerates the non-negotiable cases                                                                                        | ✅ `quickstart.md` names the required test set per layer; no feature API service or screen ships untested                                                               |
| **III. UX Consistency**                | Loading, empty, error and permission-denied states on every data view; 422 mapped to fields; destructive actions confirmed; 403/404/429 policy; semantic HTML, focus, keyboard; i18n copy; light + dark + RTL                                                    | ✅ FR-006, FR-016, FR-035, FR-046, FR-048, FR-050                                                                                                                                                             | ✅ Shared state components are Phase 2 deliverables consumed by Phase 3 screens; account closure uses type-to-confirm per clarification                                 |
| **IV. Performance Budgets**            | Lazy feature routes; server-side pagination; teardown for every subscription, timer and listener; declared budget deltas                                                                                                                                         | ✅ FR-053, SC-014. **R10 raises budgets before Material lands**, otherwise the build fails on arrival                                                                                                         | ✅ Renewal timer bound to `DestroyRef`; no polling in this feature; no lists to paginate                                                                                |
| **V. Tenant Boundaries**               | No `X-Tenant-ID`; no multi-guard machinery; tenant scope from typed sources                                                                                                                                                                                      | ✅ FR-058 and SC-013 assert zero occurrences                                                                                                                                                                  | ✅ Contract test asserts the header is absent on every request; no tenant-scoped data exists in this feature                                                            |

**Result: PASS at both gates.** No violations; Complexity Tracking is therefore omitted.

Two constitution-adjacent items are consciously **deferred**, matching master plan Phase 13 and
recorded in `research.md`: Content-Security-Policy hardening, and client observability. Neither
weakens a principle — the credential-storage decision they would mitigate is already fixed, and the
global error handler built in Phase 1 is the attachment point for logging later.

## Project Structure

### Documentation (this feature)

```text
specs/001-admin-auth/
├── plan.md              # This file
├── spec.md              # Feature specification
├── research.md          # Phase 0 output — R1–R12 decisions
├── data-model.md        # Phase 1 output — entities, validation, state machines
├── quickstart.md        # Phase 1 output — how to run and validate
├── contracts/           # Phase 1 output — endpoint, envelope and UI contracts
│   ├── auth-endpoints.md
│   ├── envelope-and-errors.md
│   └── ui-contracts.md
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 output — created by /speckit-tasks, not here
```

### Source Code (repository root)

```text
src/
├── main.ts
├── styles.scss                          # M3 mat.theme() + global imports
├── styles/
│   ├── _tokens.scss                     # ported palette, spacing, radius, shadow
│   ├── _utilities.scss  _form.scss  _ui-kit.scss  _sidebar.scss
│   └── _rtl.scss
│
├── app/
│   ├── app.ts / app.html / app.scss / app.config.ts / app.routes.ts
│   │
│   ├── core/
│   │   ├── api/            api-client.service.ts, crud-api.service.ts, query-params.util.ts
│   │   ├── auth/           auth.service.ts, session.store.ts, token.storage.ts,
│   │   │                   refresh.scheduler.ts, password-recovery.store.ts, auth.models.ts
│   │   ├── authorization/  permission.service.ts, has-permission.directive.ts,
│   │   │                   permission-keys.ts  ← GENERATED, do not edit
│   │   ├── interceptors/   auth-token, locale, loading, error
│   │   ├── guards/         auth, guest, permission, unsaved-changes, recovery-step
│   │   ├── errors/         api-error.model.ts, global-error-handler.ts
│   │   ├── i18n/           i18n.service.ts, direction.service.ts
│   │   ├── preferences/    preference.storage.ts, theme.service.ts
│   │   ├── notifications/  toast.service.ts
│   │   ├── loading/        loading.service.ts
│   │   ├── config/         environment access
│   │   └── models/         api-response.ts, paginated.ts, api-error.ts, nav-item.ts
│   │
│   ├── layout/
│   │   ├── dashboard-layout/  auth-layout/  sidebar/  header/  footer/  customizer/
│   │   ├── page-header/       breadcrumbs
│   │   └── navigation/        nav-item.model.ts, nav.config.ts
│   │
│   ├── shared/
│   │   ├── components/     confirm-dialog/, type-to-confirm-dialog/, status-chip/,
│   │   │                   empty-state/, error-state/, skeleton/, password-field/
│   │   ├── directives/  pipes/
│   │   └── validators/     password-policy.validator.ts, phone-e164.validator.ts
│   │
│   ├── features/
│   │   ├── auth/           auth.routes.ts, services/auth-api.service.ts,
│   │   │                   pages/{login, forgot-password, verify-code, reset-password, logout}/
│   │   ├── profile/        profile.routes.ts, services/profile-api.service.ts,
│   │   │                   pages/{profile, change-password, devices}/
│   │   └── dashboard/      placeholder proving shell + guards
│   │
│   └── domain/
│       ├── enums/          ← GENERATED, do not edit
│       └── models/         admin.model.ts, role.model.ts
│
├── environments/
└── public/i18n/{en,ar}.json
```

**Structure Decision**: Single-project SPA. The feature is frontend-only — the Laravel API is a
separate repository consumed over HTTP — so the "web application" split does not apply. The layout
follows master plan §2 with three deliberate additions justified by this feature's requirements:
`core/preferences/` (separate from `core/auth/` per research R6, so preferences survive sign-out
without diluting the session-storage boundary), `core/auth/password-recovery.store.ts` with a
matching `recovery-step` guard (per R8, keeping the recovery code out of the URL and out of storage),
and `shared/components/type-to-confirm-dialog/` (required by the account-closure clarification).

## Phasing

Ordered by dependency; each phase is independently verifiable.

| Phase         | Delivers                                                                                                                                                                                                                                                         | Verified by                                                                            |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **0 — Setup** | SSR removed; `strict` enabled; Material/CDK/Sass/ngx-translate/remixicon added; `styles.css` → `styles.scss` with `mat.theme()`; design tokens ported; budgets raised; path aliases                                                                              | `npm run build` and `npm test` green on a themed blank page                            |
| **1 — Core**  | `ApiClient`, `CrudApiService`, interceptor chain, `TokenStorage`, `SessionStore`, `AuthService`, `RefreshScheduler`, `PermissionService` + directive, five guards, `ToastService`, `LoadingService`, i18n + direction, global error handler, `PreferenceStorage` | Unit tests against a mocked backend covering the envelope, error and renewal contracts |
| **2 — Shell** | `DashboardLayout`, `AuthLayout`, permission-filtered `Sidebar` from `NavItem[]`, `Header`, `Footer`, `Customizer`, `ThemeService`, `PageHeader`/breadcrumbs, shared state components and dialogs                                                                 | Placeholder dashboard renders in light, dark and RTL at mobile and desktop             |
| **3 — Auth**  | `login`, `forgot-password`, `verify-code`, `reset-password`, `logout`, `profile`, `change-password`, `devices`; refresh scheduling; session restore; `returnUrl`; full error table                                                                               | Real sign-in against a local backend; all 13 operations exercised                      |

## Key design decisions carried into tasks

1. **Strict TypeScript is the first task**, not a hardening step — enabling it after Phases 1–3 would
   mean revisiting every file (research R3).
2. **Budgets are raised before Material is installed**, or the very next build fails (research R10).
3. **Error handling keys off HTTP status, never a body field** — the 422 body has no `success` key and
   the throttle body has no envelope at all (spec N2, N4).
4. **Session restore re-fetches the account** rather than trusting stored identity, because renewal
   returns no identity (spec N6, FR-011).
5. **The recovery code never enters the URL or storage** and is guarded per step (research R8).
6. **Device tokens are never rendered**; the devices view shows a count and current-browser status
   (clarification, FR-034).
7. **Account closure uses type-to-confirm**, not the ordinary confirm dialog (clarification, FR-035).
8. **Blocked is permanent, not a cooldown** — the copy must say "contact an administrator", and the
   sign-in form warns as the third attempt approaches (spec N3, FR-003, FR-007).

## Complexity Tracking

No constitution violations. Section intentionally empty.
