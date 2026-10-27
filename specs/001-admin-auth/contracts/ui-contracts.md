# Contract: Routes, Guards and Shared UI

**Feature**: `001-admin-auth`

---

## 1. Route map

```
/auth                              AuthLayout, canMatch: guestGuard
  /auth/login                      sign-in
  /auth/forgot-password            recovery step 1 — request a code
  /auth/verify-code                recovery step 2 — canMatch: recoveryStepGuard('verify')
  /auth/reset-password             recovery step 3 — canMatch: recoveryStepGuard('reset')
  /auth/logout                     performs sign-out, then redirects

/                                  DashboardLayout, canMatch: authGuard
  /dashboard                       placeholder proving shell + guards
  /profile                         own account; canDeactivate: unsavedChangesGuard
  /profile/change-password
  /profile/devices

/forbidden                         not-permitted page
/**                                not-found page
```

Route `data` carries `{ breadcrumb, title, permission? }`. No route in this feature declares a
`permission` — every authenticated administrator may reach their own profile. `permissionGuard` is
still built and unit-tested here because Phase 4 depends on it.

Every feature area is lazily loaded (FR-053). Only core, auth infrastructure and layout are eager.

## 2. Guards

| Guard                 | Type            | Behavior                                                      |
| --------------------- | --------------- | ------------------------------------------------------------- |
| `authGuard`           | `CanMatch`      | Credential present, else `/auth/login?returnUrl=<attempted>`  |
| `guestGuard`          | `CanMatch`      | Already authenticated → `/dashboard`                          |
| `permissionGuard`     | `CanMatch`      | `route.data.permission` (one key or an array) → `/forbidden`  |
| `unsavedChangesGuard` | `CanDeactivate` | Dirty form → confirmation dialog                              |
| `recoveryStepGuard`   | `CanMatch`      | Required recovery state present, else `/auth/forgot-password` |

`recoveryStepGuard` is what makes "reload discards the in-progress code" deterministic (FR-024).

## 3. Screen behavior

### Sign-in

Single `identity` field (never labelled "Email"), password field with a reveal toggle, submit.
Links to forgot-password only. **No registration link, no social sign-in, no "remember me"** — none
exists on this guard. Renders the five refusal states from the error contract. Warns as
`login_attempts` approaches 3, and after a block explains that another administrator must clear it.

### Recovery, three routed steps

Request → verify → reset, with the state machine in `data-model.md`. Resend is available on the verify
step. No message anywhere states whether an account exists (FR-020). Password entry lists each unmet
policy rule individually.

### Profile

Reactive form over the fields in `auth-endpoints.md`. `phone` is required and E.164. Avatar validated
locally for type and size before any upload; submits multipart only when an avatar is present.
Uniqueness conflicts map to `username` / `email`. Unsaved changes are guarded.

### Change password

Current password, new password, confirmation. `401` maps to the current-password field. Same policy
component as the reset step.

### Devices

Shows the registered count and whether this browser is registered, plus a register action, plus an
empty state. **Never renders a token value, whole or partial** (FR-034).

### Account closure

Type-to-confirm dialog: the destructive button stays disabled until the administrator types their own
`username` exactly. States that closure is not self-reversible. On success, ends the session.

## 4. Shared components built here

| Component                      | Contract                                                              |
| ------------------------------ | --------------------------------------------------------------------- |
| `<app-confirm-dialog>`         | Title, body, confirm/cancel labels, destructive flag → boolean        |
| `<app-type-to-confirm-dialog>` | Adds `expectedValue` and a prompt; confirm disabled until exact match |
| `<app-password-field>`         | Reveal toggle, policy rule list, confirmation matching                |
| `<app-empty-state>`            | Icon, title, description, optional action                             |
| `<app-error-state>`            | Message and retry callback                                            |
| `<app-skeleton>`               | Shape and repeat count                                                |
| `<app-status-chip>`            | Value plus a generated label map — **never a literal**                |
| `<app-page-header>`            | Title and breadcrumbs from route `data`                               |

## 5. Layout and presentation

`DashboardLayout` composes sidebar, header, outlet and footer; `AuthLayout` is a real component with
no navigation — deliberately replacing the design reference's hard-coded URL check.

The sidebar renders from `NavItem[]` filtered by permission; a group whose children are all filtered
out is itself hidden. It collapses below 1200 px and becomes an overlay below 992 px.

The presentation settings panel exposes appearance, sidebar style, header style, sidebar position,
sidebar visibility, card border and card rounding. Every option applies immediately and persists
(FR-044a).

Language switching between `en` and `ar` sets the document direction and language attributes; `ar`
implies RTL and the two can never disagree.

## 6. Accessibility

Every control keyboard-operable with a visible focus ring. Labels on every field. Dialogs trap focus
and restore it on close (CDK provides this). Toasts announced via `LiveAnnouncer`. `aria-current` on
the active navigation entry. Body and chip colors verified at ≥ 4.5:1 contrast in both appearances.

## 7. Required test coverage

**Unit** — envelope normalization (`data[]`, `items[]`, absent `data`); error mapping for all three
failure shapes including `Retry-After`; permission checks (`type 1` grants unlisted keys, `type 2`
respects the list, `null` grants nothing, multi-segment keys match whole); single-flight renewal and
single replay; `401` on sign-in never renews; `403`/`404` never sign out; password policy validator;
E.164 validator; each guard's allow and deny paths; recovery state machine transitions and clearing.

**Component** — sign-in (all five refusals, attempt warning, `returnUrl`); each recovery step
including resend and invalid code; profile (validation, uniqueness mapping, avatar rejection, unsaved
guard); change password (wrong current password); devices (count, current-browser status, empty
state, **no token rendered**); closure dialog (disabled until exact match).

**Contract** — no request carries `X-Tenant-ID`; `npm run gen:types:check` reports no drift.
