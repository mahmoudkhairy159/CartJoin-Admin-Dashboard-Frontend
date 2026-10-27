# Phase 1 Data Model: Admin Authentication & Application Foundation

**Feature**: `001-admin-auth` | **Date**: 2026-08-15

Client-side shapes only. Field names mirror the backend payloads exactly (snake_case) at the
transport boundary; no renaming happens in transit, so a reader can match any field to its source
resource. Validation rules restate what the backend enforces, mirrored client-side so failures are
caught before a round trip.

---

## Envelope types

```
ApiResponse<T>
  success     boolean        present on most responses; ABSENT on validation failures (N2)
  statusCode  number
  data        T | undefined  ABSENT on message-only successes (N1)
  message     string | undefined

Pagination
  total, per_page, current_page, last_page  number
  from, to                                   number | null

Paginated<T>
  items       T[]            normalized from either `data.data[]` or `data.items[]` (C1)
  pagination  Pagination

ApiError
  statusCode  number
  message     string
  errors      Record<string, string[]> | undefined
  retryAfter  number | undefined   seconds, from the Retry-After header (N4)
```

**Rules**

- `data` is optional. Sign-out, change-password, device registration and account closure return a
  message only (N1); treating a missing `data` as malformed would break four operations.
- Failure classification uses the HTTP status. The validation body carries no `success` key (N2), and
  the route-level throttle body carries neither `success` nor `statusCode` (N4).
- `Paginated` is defined here for the shared core but is unused by this feature — no endpoint in
  scope returns a list. It exists so Phase 4 inherits it already tested.

---

## Administrator

Source: `AdminResource`. Returned by sign-in, current-account lookup, and profile update.

| Field                      | Type           | Notes                                                          |
| -------------------------- | -------------- | -------------------------------------------------------------- |
| `id`                       | number         |                                                                |
| `email`                    | string         | unique across administrators                                   |
| `username`                 | string         | unique; also the value typed to confirm account closure        |
| `phone`                    | string         | E.164                                                          |
| `birth_date`               | string \| null | date only                                                      |
| `name`                     | string         |                                                                |
| `is_active`                | 0 \| 1         | tinyint boolean; `0` refuses sign-in with "inactive"           |
| `blocked`                  | 0 \| 1         | `1` refuses sign-in with "blocked"; **not self-clearing** (N3) |
| `login_attempts`           | number         | drives the pre-threshold warning (FR-007); threshold is 3      |
| `last_failed_login_at`     | string \| null |                                                                |
| `last_login_at`            | string \| null |                                                                |
| `image_url`                | string \| null | avatar                                                         |
| `created_at`, `updated_at` | string         |                                                                |
| `role`                     | Role           | nested, always present                                         |

`created_by` / `updated_by` appear only when the backend eager-loads them; both are optional here and
unused by this feature.

---

## Role

Source: `BaseRoleResource`. Nested on Administrator; the sole client-side authorization source.

| Field             | Type                    | Notes                                                     |
| ----------------- | ----------------------- | --------------------------------------------------------- |
| `id`              | number                  |                                                           |
| `name`            | string                  |                                                           |
| `description`     | string \| null          |                                                           |
| `permission_type` | 1 \| 2                  | **integer on read** — `1` = all, `2` = specific list (C2) |
| `permissions`     | PermissionKey[] \| null | meaningful only when `permission_type` is `2`             |
| `admins_count`    | number \| undefined     | not used by this feature                                  |

**Authorization rule** (mirrors the backend check):

```
has(key):
  role absent            → false
  permission_type === 1  → true      // even for keys absent from `permissions`
  otherwise              → permissions?.includes(key) ?? false
```

`PermissionKey` is the generated union in `core/authorization/permission-keys.ts`. Keys are **opaque**
— never split, parsed, or pattern-matched (FR-038). Real keys are irregular in shape:
`catalog.products.publish`, `settings.platform.manage`, `user_groups.show`.

---

## Session

Client-only. Not a backend resource.

| Field       | Type                  | Notes                                                                 |
| ----------- | --------------------- | --------------------------------------------------------------------- |
| `token`     | string                | the sole persisted item; `token.storage.ts` is the only reader/writer |
| `expiresAt` | number                | epoch ms, derived at receipt from `expires_in_minutes`                |
| `admin`     | Administrator \| null | held in memory only; re-fetched on start, never persisted             |

**Lifecycle**

```
anonymous ──sign-in ok──────────► authenticated
authenticated ──T−2min reached──► renewing ──ok──► authenticated
                                          └─fail─► anonymous (clear, route to sign-in)
authenticated ──401 on request──► renewing (single-flight; all waiters replay once after)
authenticated ──sign-out────────► anonymous
authenticated ──closure done────► anonymous
app start with stored token─────► restoring ──account lookup ok──► authenticated
                                            └─────────fail───────► anonymous
```

Only the credential persists. Identity is always re-fetched on start because renewal returns no
identity (N6), so a persisted copy could silently go stale after a profile change.

---

## Password Recovery Attempt

In-memory only, for the duration of the journey (R8). Never stored, never placed in the URL.

| Field   | Type                               | Notes                                                    |
| ------- | ---------------------------------- | -------------------------------------------------------- |
| `email` | string                             | captured at step 1                                       |
| `code`  | string \| null                     | set once verified at step 2; re-submitted at step 3 (N5) |
| `step`  | `'request' \| 'verify' \| 'reset'` | drives the step guard                                    |

**State machine**

```
request ──submit email (always succeeds, N7)──► verify
verify  ──resend code──────────────────────────► verify
verify  ──valid code (201, no credential, N5)──► reset
verify  ──invalid code (400)───────────────────► verify
reset   ──new password accepted────────────────► cleared, route to sign-in
any     ──reload / navigate away───────────────► cleared, route to request
```

A route guard enforces that `verify` requires an email and `reset` requires a verified code;
otherwise it redirects to `request`. This is what makes "reload discards the code" deterministic.

---

## Registered Devices

Source: `AdminRepository::getFcmToken()` — a **flat array of token strings**, no metadata (N9).

| Derived value                | Type    | How                                          |
| ---------------------------- | ------- | -------------------------------------------- |
| `registeredCount`            | number  | array length                                 |
| `isCurrentBrowserRegistered` | boolean | current browser's token present in the array |

Token values are secrets and are **never rendered**, whole or partial (FR-034). Registration submits
`{ token, device_id? }`.

---

## Preferences

Client-only, persisted by `preference.storage.ts` under a `ui.*` namespace, surviving sign-out (R6).

| Field                                                                                     | Type                | Default                                        |
| ----------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------- |
| `appearance`                                                                              | `'light' \| 'dark'` | system preference on first visit               |
| `language`                                                                                | `'en' \| 'ar'`      | `'en'`                                         |
| `direction`                                                                               | `'ltr' \| 'rtl'`    | derived from `language`, not set independently |
| `sidebarDark`, `headerDark`, `sidebarRight`, `sidebarHidden`, `cardBorder`, `cardRounded` | boolean             | per design-reference defaults                  |

Direction is derived rather than stored so language and direction cannot disagree.

---

## Validation rules (mirrored client-side)

| Field                | Rule                                                                                                   | Source                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `identity` (sign-in) | required; email, username or phone accepted in one field                                               | `AdminLoginRequest`                                             |
| `password` (sign-in) | required; no format check — never hint at the policy here                                              | `AdminLoginRequest`                                             |
| `email` (recovery)   | required, valid email; **no existence check**                                                          | `ForgotPasswordRequest` (N7)                                    |
| `code`               | required, alphanumeric                                                                                 | `AdminVerifyResetPasswordRequest`                               |
| **New password**     | required; min 8; max 256; must contain lowercase, uppercase, digit and symbol; must match confirmation | `AdminResetPasswordRequest`, `AdminChangePasswordRequest` (N10) |
| `old_password`       | required                                                                                               | `AdminChangePasswordRequest`                                    |
| `name` (profile)     | required; min 6; max 256                                                                               | `AuthUpdateAdminRequest` (N8)                                   |
| `username` (profile) | required; min 6; max 256; unique                                                                       | `AuthUpdateAdminRequest`                                        |
| `email` (profile)    | required; valid; unique                                                                                | `AuthUpdateAdminRequest`                                        |
| `phone` (profile)    | **required**; `+` followed by 10–15 digits                                                             | `AuthUpdateAdminRequest`                                        |
| `birth_date`         | optional; valid date                                                                                   | `AuthUpdateAdminRequest`                                        |
| `image`              | optional; jpeg/png/jpg/svg; ≤ 5 MB; rejected locally before upload                                     | `AuthUpdateAdminRequest`                                        |
| `token` (device)     | required                                                                                               | `UpdateFcmTokenRequest`                                         |

The password policy appears at two entry points and is implemented once as a shared validator
returning per-rule results, so each unmet rule can be listed individually (FR-025).

---

## Navigation item

Client-only. Drives the permission-filtered sidebar (FR-043).

| Field        | Type                                          | Notes                                      |
| ------------ | --------------------------------------------- | ------------------------------------------ |
| `label`      | string                                        | translation key, not literal copy (FR-046) |
| `icon`       | string                                        |                                            |
| `route`      | string \| undefined                           | absent for a group header                  |
| `permission` | PermissionKey \| PermissionKey[] \| undefined | undefined means always visible             |
| `children`   | NavItem[] \| undefined                        | one nesting level                          |

A group with no visible children is itself hidden, so filtering never leaves an empty expandable
section. In this feature the definition holds only the placeholder dashboard entry; Phase 4 onward
populates the nine sections.
