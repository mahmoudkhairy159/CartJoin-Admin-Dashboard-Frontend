# Contract: Authentication Endpoints

**Feature**: `001-admin-auth` | **Guard**: `admin-api` | **Base**: `/api/admin/v1`

Verified against `Modules/Auth/routes/admin-api.php` and the Admin controllers in the backend
repository on 2026-08-15. **The route file is the authority** — where the backend's prose
documentation or the Postman collection disagrees, this table wins.

All 13 operations in scope. Every authenticated call carries `Authorization: Bearer <token>`.
**No call carries `X-Tenant-ID`** (FR-058).

---

## Session

### `POST /auth/login` — throttled 5/min

Unauthenticated. Rate limited at the route level.

```jsonc
// request
{ "identity": "admin@example.com", "password": "…" } // identity = email OR username OR phone
```

```jsonc
// 200
{ "success": true, "statusCode": 200, "message": "…",
  "data": { "admin": { …Administrator }, "token": "…", "expires_in_minutes": 43200 } }
```

| Status | Meaning                                     | UI behavior                                                             |
| ------ | ------------------------------------------- | ----------------------------------------------------------------------- |
| 200    | Signed in                                   | Store credential, schedule renewal, route to `returnUrl` or dashboard   |
| 401    | Invalid credentials **or unknown identity** | One generic message. Never distinguish (FR-002)                         |
| 400    | Account blocked                             | "Contact an administrator" — **permanent, not a cooldown** (N3, FR-003) |
| 403    | Account inactive                            | Distinct inactive message (FR-004)                                      |
| 429    | Rate limited                                | Cooldown from `Retry-After`; disable submit (FR-005)                    |
| 422    | Validation                                  | Map `errors` to fields (FR-006)                                         |

> **Lockout (N3)**: the threshold is **3** failed attempts, and crossing it sets `blocked = 1`
> permanently. The backend's "temporarily blocked" 429 branch requires the account _not_ to be
> blocked and is therefore unreachable — every 429 seen here comes from the route throttle. Warn the
> administrator as `login_attempts` approaches 3 (FR-007).

### `POST /auth/logout`

Authenticated. No request body.

```jsonc
// 200 — message-only, NO data key (N1)
{ "message": "…", "statusCode": 200, "success": true }
```

Clear the credential and cancel the scheduled renewal regardless of the outcome.

### `POST /auth/refresh-token`

Authenticated. No request body.

```jsonc
// 200
{
  "success": true,
  "statusCode": 200,
  "message": "…",
  "data": { "token": "…", "expires_in_minutes": 43200 },
}
```

> **Returns no administrator (N6).** Renewal updates the credential and the expiry only. Restoring
> identity requires `GET /auth/get-info`.

### `GET /auth/get-info`

Authenticated. Returns the current `Administrator` including the nested `role`. This is the session
restore call (FR-011).

### `POST /auth/update-info`

Authenticated. **POST, not PUT/PATCH.** Multipart when an avatar is included; JSON otherwise.

| Field        | Required | Rule                           |
| ------------ | -------- | ------------------------------ |
| `name`       | yes      | min 6, max 256                 |
| `username`   | yes      | min 6, max 256, unique         |
| `email`      | yes      | valid, unique                  |
| `phone`      | **yes**  | `+` then 10–15 digits          |
| `birth_date` | no       | date                           |
| `image`      | no       | file; jpeg/png/jpg/svg; ≤ 5 MB |

Returns the updated `Administrator`. 422 maps uniqueness conflicts onto `username` / `email`.

> The Postman collection shows only four JSON fields for this request. It is incomplete — `phone` is
> required and `image` is a file upload (N8).

---

## Account management

### `POST /me/change-password`

```jsonc
{ "old_password": "…", "password": "…", "password_confirmation": "…" }
```

| Status | Meaning                                                      |
| ------ | ------------------------------------------------------------ |
| 200    | Changed — **message-only, no data** (N1)                     |
| 401    | Current password incorrect → map to the `old_password` field |
| 422    | Policy violation → map to `password`                         |

Policy (N10): min 8, max 256, at least one lowercase, one uppercase, one digit, one symbol, and a
matching confirmation.

### `POST /me/update-fcm-token`

```jsonc
{ "token": "…", "device_id": "…" } // device_id optional
```

`201` on success, `400` on failure. Message-only (N1).

### `GET /me/get-fcm-token`

```jsonc
// 200 — data is a FLAT ARRAY OF STRINGS (N9)
{ "success": true, "statusCode": 200, "data": ["token-a", "token-b"] }
```

No device name, platform, or last-used date exists. Derive count and current-browser membership only;
**never render a token value** (FR-034).

### `DELETE /me/account`

No request body. `200` message-only on success, `400` on failure. Ends the session.

Gated in the UI by a type-to-confirm dialog requiring the administrator's own `username` (FR-035).

---

## Password recovery

Three steps. The code is carried in memory between them — never in the URL, never in storage (R8).

### `POST /forgot-password` — throttled 5/min

```jsonc
{ "email": "admin@example.com" }
```

**Always `200`**, whether or not the email matches an account — deliberate anti-enumeration, with no
existence check in validation (N7). The UI must never state that an account does or does not exist
(FR-020).

### `POST /resend-otp-code` — throttled 5/min

Same request. Succeeds with **`201`**, not `200` (N5).

### `POST /verify-otp-code` — throttled 5/min

```jsonc
{ "email": "admin@example.com", "code": "123456" }
```

| Status  | Meaning                                                                                        |
| ------- | ---------------------------------------------------------------------------------------------- |
| **201** | Code valid — **and no credential is returned** (N5). The code must be re-sent at the next step |
| 400     | Invalid or expired code — indistinguishable from an unknown email, by design                   |

### `POST /reset-password`

```jsonc
{ "email": "…", "code": "…", "password": "…", "password_confirmation": "…" }
```

`200` on success (message-only), `400` on invalid code, `422` on policy violation. The `code` is the
same value verified in the previous step.

---

## Cross-cutting rules

1. **Success is any 2xx.** Do not test for `=== 200` — resend, verify and device registration return
   `201` (N5).
2. **`data` may be absent.** Four operations return a message only (N1).
3. **Classify failures by HTTP status**, never by a body field — the 422 body has no `success` key
   and the throttle body has no envelope (N2, N4).
4. **`401` on a non-auth endpoint** triggers one renewal and one replay; concurrent 401s share a
   single renewal (FR-013, FR-014).
5. **`401` on `/auth/login` is a credential failure, not an expiry** — it must never trigger renewal.
6. **`403` and `404` never sign the administrator out** (FR-016).
7. **Throttled endpoints** are `login`, `forgot-password`, `resend-otp-code`, `verify-otp-code` — all
   at 5 per minute, all returning `Retry-After`.
