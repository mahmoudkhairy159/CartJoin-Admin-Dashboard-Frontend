# Contract: Response Envelope, Error Policy and Session Lifecycle

**Feature**: `001-admin-auth`

The single behavioral contract for `ApiClient`, the interceptor chain, and the renewal scheduler.
Every rule here is directly testable and is the reason the corresponding unit test exists.

---

## 1. Success envelope

```jsonc
// standard
{ "success": true, "statusCode": 200, "data": { … }, "message": "optional" }

// paginated list (not used by this feature; defined for reuse)
{ "success": true, "statusCode": 200,
  "data": { "data": [ … ], "pagination": { "total": 100, "per_page": 15,
            "current_page": 1, "last_page": 7, "from": 1, "to": 15 } } }

// message-only — NOTE: no `data` key at all
{ "message": "…", "statusCode": 200, "success": true }
```

**`ApiClient` obligations**

| Rule                                                                | Test                                                        |
| ------------------------------------------------------------------- | ----------------------------------------------------------- |
| Unwrap `body.data` for standard responses                           | Returns the inner object, not the envelope                  |
| Normalize `data.data[]` **and** `data.items[]` to `Paginated.items` | Both fixture shapes yield the same result                   |
| Preserve `pagination.from` / `to` as `number \| null`               | Nulls survive; not coerced to `0`                           |
| Tolerate an absent `data` key                                       | Message-only response resolves successfully, does not throw |
| Treat any 2xx as success                                            | `201` from resend / verify / device registration resolves   |

> Two backend collections use `items` instead of `data` — the notification collection and one loyalty
> collection. Notifications appear on this surface, so the outlier is real, not theoretical.

---

## 2. Failure envelopes — three distinct shapes

```jsonc
// A. application error
{ "message": "…", "success": false, "statusCode": 400, "errors": [ … ] }   // `errors` omitted when empty

// B. validation failure — NO `success` KEY
{ "errors": { "field": ["message"] }, "message": "…", "statusCode": 422 }

// C. route throttle — framework default, NO envelope at all
{ "message": "Too Many Attempts." }        // + Retry-After header
```

**Absolute rule: classify by HTTP status, never by `body.success`.** Shape B has no `success` key and
shape C has neither `success` nor `statusCode`; any parser keyed on the body misclassifies both.

**Mapping to `ApiError`**

| From                  | `statusCode`        | `message`                                  | `errors`                     | `retryAfter`                  |
| --------------------- | ------------------- | ------------------------------------------ | ---------------------------- | ----------------------------- |
| A                     | body or HTTP status | body `message`                             | body `errors` when an object | —                             |
| B                     | 422                 | body `message`                             | body `errors`                | —                             |
| C                     | 429                 | body `message`, else a translated fallback | —                            | `Retry-After` header, seconds |
| network / no response | 0                   | translated offline message                 | —                            | —                             |

---

## 3. Error policy by status

| Status               | Policy                                                                          | Signs out?            |
| -------------------- | ------------------------------------------------------------------------------- | --------------------- |
| 401 on `/auth/login` | Generic invalid-credentials message                                             | No                    |
| 401 elsewhere        | One renewal, one replay; on failure clear and route to sign-in with `returnUrl` | Only if renewal fails |
| 400 on `/auth/login` | Blocked — permanent, "contact an administrator"                                 | No                    |
| 403 on `/auth/login` | Inactive account message                                                        | No                    |
| 403 elsewhere        | Toast "you don't have permission"                                               | **No**                |
| 404                  | Not-found state. Never implies the record exists elsewhere                      | **No**                |
| 422                  | Map `errors` onto form fields; unmapped keys → form-level summary               | No                    |
| 429                  | Cooldown using `Retry-After`; disable submit until it elapses                   | No                    |
| 5xx / network        | Error state with retry                                                          | No                    |

`403` and `404` not signing the administrator out is a named requirement (FR-016) with its own test,
because getting it wrong is a common and highly disruptive regression.

---

## 4. Interceptor chain

Order is fixed: **`auth-token` → `locale` → `loading` → `error`**.

| Interceptor  | Behavior                                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth-token` | Adds `Authorization: Bearer <token>` when a credential exists. **Skips** `/auth/login`, `/forgot-password`, `/resend-otp-code`, `/verify-otp-code`, `/reset-password` |
| `locale`     | Adds `Accept-Language: en \| ar` from the current language                                                                                                            |
| `loading`    | Increments/decrements the global in-flight counter; a context token lets background calls opt out                                                                     |
| `error`      | Maps failures to `ApiError` per §2–3 and owns the renewal-and-replay flow                                                                                             |

**No tenant-header interceptor exists.** A contract test asserts that no request from anywhere in the
application carries `X-Tenant-ID` (FR-058, SC-013).

---

## 5. Session renewal

**Proactive**: on receiving a credential, schedule a renewal at `expires_in_minutes − 2`. Reschedule
on every new credential. Cancel on sign-out, on account closure, and on teardown via `DestroyRef`.

**Reactive**: on a `401` from a non-auth endpoint —

```
first 401  → start renewal, hold the request
more 401s  → attach to the SAME in-flight renewal, do not start another
renewal ok → replay every held request exactly once
renewal ✗  → clear session, cancel schedule, route to /auth/login?returnUrl=<current>
replay ✗   → surface the error; do NOT renew again
```

| Rule                                            | Test                                               |
| ----------------------------------------------- | -------------------------------------------------- |
| Exactly one renewal for N concurrent 401s       | Three parallel 401s issue one renewal call         |
| Each held request replays exactly once          | No duplicate side effects                          |
| A failed replay does not re-trigger renewal     | No infinite loop                                   |
| `401` from `/auth/login` never triggers renewal | Renewal call count is zero                         |
| Renewal response carries no administrator       | Identity in the store is unchanged by renewal (N6) |
| Timer is cancelled on teardown                  | No pending timer after destroy                     |

---

## 6. Session restore on start

```
stored credential? ──no──► anonymous, continue to the requested route (guard redirects)
        │ yes
        └─► GET /auth/get-info
              ├─ 200 → populate identity, role and permissions; schedule renewal
              └─ any failure → clear the credential silently, route to sign-in
```

Identity is **always re-fetched**, never restored from storage, because renewal returns no identity
(N6) and a persisted copy would go stale after a profile change. A failure here is silent — no error
toast on a cold start with an expired credential (FR-011).

---

## 7. Storage boundaries

| Module                                   | Owns                                                                   | Survives sign-out        |
| ---------------------------------------- | ---------------------------------------------------------------------- | ------------------------ |
| `core/auth/token.storage.ts`             | The credential and its expiry. **The only session-storage touchpoint** | No — cleared on sign-out |
| `core/preferences/preference.storage.ts` | Appearance, presentation options, language                             | Yes                      |

No other module reads or writes browser storage. `PasswordRecoveryStore` is memory-only by design —
the recovery code is a secret and must not outlive the journey (FR-024).
