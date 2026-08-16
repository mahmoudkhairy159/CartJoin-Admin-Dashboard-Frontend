# Prompt: Harden Auth Architecture, Design & Validation

Use this prompt as the full brief for an AI coding agent. Execute it against the **Platform Admin** Angular dashboard only. Do not expand into Phases 4–13 feature CRUD.

---

## Role

You are a senior Angular architect working on an Angular 22 standalone, zoneless, Vitest-based Platform Admin SPA. Your job is to **refactor and harden what already exists** (Phases 0–3 / `001-admin-auth`) so the codebase becomes more **reusable**, **maintainable**, and **testable** — while tightening **UI design fidelity to Tagus** and **client validation fidelity to the Laravel Auth + Admin Form Requests**.

Prefer surgical extraction and consolidation over greenfield rewrites. Preserve working auth behavior unless a contract or Tagus mismatch requires a change.

---

## Non-negotiable project rules

Read and obey before any edit:

1. `AGENTS.md` and `CLAUDE.md` (hard rules, scope boundary, codegen).
2. `documentation/frontend-implementation-plan.md` (D1–D12, auth §4, envelope §6, definition of done §15).
3. Feature docs/specs for the current surface:
   - `documentation/features/auth.md`
   - `specs/001-admin-auth/` (especially `spec.md`, `plan.md`, `data-model.md`, `contracts/auth-endpoints.md`, `contracts/envelope-and-errors.md`, `contracts/ui-contracts.md`, `tasks.md`)

**Contract authority order (highest wins):**

1. Backend route files + Form Requests + Controllers/Resources under:
   - `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Auth/`
   - `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Admin/`
2. `specs/001-admin-auth/contracts/*`
3. `Laravel-Multitenancy-Ecommerce-Single-DB/documentation/postman/Admin APIs.postman_collection.json` (Auth + related Me endpoints grouping)
4. Backend prose docs under `Laravel-Multitenancy-Ecommerce-Single-DB/documentation/` — useful for context, **wrong on verified points C1–C4**; never invent from them.

**Design authority:**

- `tagus-angular-material-design-admin-dashboard-template/tagus/` — port markup structure, SCSS tokens, spacing, form chrome, auth page composition.
- Never commit the Tagus folder or its demo media.
- Port design; rewrite behavior with signals. No social login, no register link, no “remember me” on this guard.

**Hard product rules (do not break):**

- Guard: `admin-api` only. Base `/api/admin/v1/`.
- Never send `X-Tenant-ID`.
- Components never call `HttpClient` directly — go through feature API / `AuthService` / `ApiClient`.
- Tokens/storage only via `core/auth/token.storage.ts`.
- Money stays string end-to-end (N/A for auth, but do not introduce float habits).
- Enums / permission keys only from generated `@domain/enums` and `@core/authorization/permission-keys`.
- 404 → not-found UI; 403 → toast, stay signed in; login `401` never triggers refresh.
- Success is any 2xx (`201` for resend/verify/FCM). Message-only successes may omit `data`.
- Password recovery never reveals account existence.
- Device tokens are secrets — never render them.

---

## Current scope (integrated endpoints only)

Refactor/enhance only screens and infra that already support these 13 operations:

| Operation | Method | Path |
|---|---|---|
| Login | `POST` | `/auth/login` |
| Logout | `POST` | `/auth/logout` |
| Refresh | `POST` | `/auth/refresh-token` |
| Get info | `GET` | `/auth/get-info` |
| Update info | `POST` | `/auth/update-info` |
| Change password | `POST` | `/me/change-password` |
| Update FCM token | `POST` | `/me/update-fcm-token` |
| Get FCM tokens | `GET` | `/me/get-fcm-token` |
| Close account | `DELETE` | `/me/account` |
| Forgot password | `POST` | `/forgot-password` |
| Resend code | `POST` | `/resend-otp-code` |
| Verify code | `POST` | `/verify-otp-code` |
| Reset password | `POST` | `/reset-password` |

Screens in scope: login, forgot-password, verify-code, reset-password, logout, profile, change-password, devices, dashboard placeholder, forbidden/not-found, shell (sidebar/header/customizer/auth-layout).

Out of scope: Admins/Roles CRUD, tenancy features, new API modules, SSR revival, NgRx.

---

## Goals

### A. Architecture — reusable, maintainable, testable

Audit `src/app/core/`, `src/app/shared/`, `src/app/features/auth/`, `src/app/features/profile/`, and `src/app/layout/`. Extract duplicated patterns that currently live inside page components (especially 422 mapping, form-level error presentation, busy/cooldown submit flows, field-error helpers).

Deliver shared building blocks that later Phase 4+ CRUD can clone:

1. **Form error utilities** (pure functions, unit-tested)
   - Map Laravel `errors: { field: string[] }` onto reactive controls (`api` error key or equivalent).
   - Unmapped keys → form-level summary.
   - Clear previous API errors on next submit.
   - Shared `fieldError(control, …)` / translate-key resolution for `required`, `email`, `minlength`, `maxlength`, `pattern`, `passwordPolicy`, `api`.

2. **Submit / async form helper** (signals + RxJS at HTTP boundary only)
   - Standardize `busy`, `formError`, throttle `429` + `Retry-After` cooldown (reuse `createCooldown`), offline (`statusCode === 0`) vs 5xx vs domain errors.
   - Keep pages thin: compose helper + validators + API call.

3. **Validator library** aligned to backend Form Requests (see Goal C)
   - Centralize under `src/app/shared/validators/`.
   - Prefer factory functions returning `ValidatorFn` / `ValidatorFn[]` keyed by domain concept (`adminPassword`, `adminPhoneE164`, `adminName`, `recoveryCode`, etc.).
   - No duplicated regex/min/max across login/profile/reset/change-password.

4. **Keep layering intact**
   - `AuthApiService` / `AuthService` / `SessionStore` / interceptors / guards remain the single session path.
   - Do not push HTTP into components.
   - Do not invent a second state store; signals stay the UI state model.

5. **Testability**
   - Pure validators and error mappers get focused Vitest unit tests.
   - Component tests stay thin: assert wiring (validators present, mapper invoked, status → message), not re-test Laravel rules.
   - Preserve existing interceptor/guard/session specs; update only where APIs move.
   - Prefer injecting small helpers over private copy-pasted methods in every page.

### B. Design — Tagus fidelity for auth + shell

Before changing markup/SCSS, open and port from:

| Need | Tagus path |
|---|---|
| Login / auth chrome | `tagus/.../authentication/login/`, `forgot-password/`, `reset-password/`, `logout/`, `confirm-mail/` |
| Auth page shell | `tagus/.../authentication/` + existing `AuthLayout` |
| Form tokens | `tagus/.../styles` partials `_form.scss`, `_utilities.scss`, `_ui-kit.scss` |
| Shell | `tagus/.../app/common/` (sidebar, header, footer) + `customizer-settings/` |
| Profile / settings pages | `tagus/.../app/pages/` closest match |

Requirements:

- Auth pages must read as Tagus: centered `tagus-form` composition, title block, muted subtitle, outlined/fill fields consistent with ported tokens, primary CTA, secondary text links — **adapted** to product rules (identity not email-only; no social/register/remember-me).
- Profile / change-password / devices must use the same form group spacing, card/border/radius customizer hooks, and dark + RTL classes already used by the shell.
- Reuse existing shared components (`password-field`, empty/error/skeleton, dialogs) rather than one-off markup.
- Verify light + dark + RTL on mobile and desktop for touched screens.
- Do not invent a new visual language; if Tagus has no exact screen, reuse Tagus tokens/spacing/card conventions.

### C. Validation — match Auth + Admin Form Requests

**Source of truth for rules** (read these files before changing validators):

Auth (admin surface):

- `Modules/Auth/App/Http/Requests/Admin/AdminLoginRequest.php`
- `Modules/Auth/App/Http/Requests/Admin/AuthUpdateAdminRequest.php`
- `Modules/Auth/App/Http/Requests/Admin/AdminChangePasswordRequest.php`
- `Modules/Auth/App/Http/Requests/Admin/AdminResetPasswordRequest.php`
- `Modules/Auth/App/Http/Requests/Admin/ForgotPasswordRequest.php`
- `Modules/Auth/App/Http/Requests/Admin/ForgotPasswordResentCodeRequest.php`
- `Modules/Auth/App/Http/Requests/Admin/AdminVerifyResetPasswordRequest.php`
- Any Admin FCM / related Me requests under Auth or Admin modules used by the 13 endpoints

Admin (parity for shared admin field rules — prepare reuse, do not build Admins CRUD):

- `Modules/Admin/App/Http/Requests/Admin/StoreAdminRequest.php`
- `Modules/Admin/App/Http/Requests/Admin/UpdateAdminRequest.php`
- `Modules/Admin/App/Support/AdminPasswordRules.php` (if present — single password rule source)

Also cross-check:

- `specs/001-admin-auth/contracts/auth-endpoints.md` (N8 phone required + multipart avatar; N10 password policy; recovery `code` not `otp`)
- `specs/001-admin-auth/contracts/envelope-and-errors.md`

**Client validation matrix to enforce (must match backend):**

| Field / flow | Client rules |
|---|---|
| Login `identity`, `password` | required only (no existence checks; anti-enumeration) |
| Forgot / resend `email` | required + email (no `exists`) |
| Verify `code` | required + alpha_num; keep length bounds sensible and documented vs backend |
| Reset / change `password` | min 8, max 256, lower+upper+digit+symbol, confirmed; payload key `old_password` on change |
| Profile `name` / `username` | required, min 6, max 256 |
| Profile `email` | required, email |
| Profile `phone` | required, `^\+\d{10,15}$` |
| Profile `birth_date` | optional date |
| Profile `image` | optional; jpeg/png/jpg/svg; ≤ 5 MB; validate before upload |
| FCM `token` | required string; never display returned tokens |

**UX mapping (keep / improve):**

| Status | Behavior |
|---|---|
| 422 | Field map via shared helper; uniqueness on username/email/phone |
| 401 login | Generic invalid credentials + attempt warning near lockout |
| 401 change-password | Map to `old_password` |
| 400 login | Blocked (permanent) message |
| 403 login | Inactive message |
| 429 | Cooldown from `Retry-After` |
| 400 verify/reset | Invalid/expired code — no account enumeration |
| 0 / 5xx | Distinct offline vs server messages (do not look like bad password) |

Mirror password policy UI (per-rule checklist) on reset **and** change-password via `<app-password-field>`.

---

## Work method

1. **Discover** — Diff current auth/profile pages against Tagus screens and against Form Request rules; list concrete duplication and gaps.
2. **Design the extraction** — Name the shared modules/files you will add under `shared/validators`, `shared/forms` (or equivalent), and any thin presentational wrappers. Keep the plan short.
3. **Implement** — Extract → rewire pages → port Tagus structure/SCSS → align validators.
4. **Test** — Add/update Vitest for new pure helpers and adjusted components; do not run `ng serve` / full `ng build` unless asked; targeted `ng test --filter …` is fine when verifying.
5. **Document briefly** — Update `documentation/features/auth.md` only if behavior or shared APIs change in a way Phase 4 must know. Do not create unrequested docs.

---

## Explicit non-goals

- Do not implement Admins/Roles list-create-edit screens.
- Do not change backend code or Postman collections.
- Do not commit `tagus-angular-material-design-admin-dashboard-template/` or `Laravel-Multitenancy-Ecommerce-Single-DB/`.
- Do not add NgRx, SSR, or multi-guard machinery.
- Do not hand-edit generated enum/permission files; run `npm run gen:types` only if backend types drifted and regeneration is required.
- Do not weaken anti-enumeration, token secrecy, or error-policy rules to “simplify” forms.

---

## Definition of done

- [ ] Duplicated form-error / submit / validation logic extracted into shared, unit-tested utilities used by auth + profile pages.
- [ ] Client validators match Auth Admin Form Requests (and shared Admin password/name/phone rules) for every integrated endpoint field.
- [ ] Auth and profile UIs visibly closer to Tagus (structure, tokens, spacing, dark/RTL) without forbidden Tagus demo features.
- [ ] All 13 endpoint behaviors and refusal mappings from `contracts/auth-endpoints.md` still hold.
- [ ] No `X-Tenant-ID`; no direct `HttpClient` in components; token access still only via `token.storage.ts`.
- [ ] Existing critical specs still pass; new helpers have focused tests.
- [ ] Summary for the human: what was extracted, what design changed, what validation was aligned, and any remaining gaps vs Tagus/backend.

---

## First message to the agent (copy/paste)

```text
Execute prompt.md end-to-end.

1. Audit current auth/profile/layout code vs Tagus auth screens and vs
   Laravel Modules/Auth + Modules/Admin Admin Form Requests for the 13
   integrated admin-auth endpoints.
2. Extract reusable form-error mapping, submit/cooldown patterns, and
   validators into shared testable modules.
3. Port Tagus design structure/tokens into the auth + profile surfaces
   (no social/register/remember-me).
4. Align client validation and 422/401/400/403/429 UX with
   specs/001-admin-auth/contracts and the Form Requests.
5. Keep architecture rules in AGENTS.md/CLAUDE.md. Do not build Phase 4 CRUD.
6. Finish with a concise summary of changes and residual gaps.
```
