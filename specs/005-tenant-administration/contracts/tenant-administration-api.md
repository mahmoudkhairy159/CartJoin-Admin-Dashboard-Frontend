# Contract: Tenant Administration API

**Guard**: `admin-api` (JWT bearer) · **Base**: `/api/admin/v1`
**Route source of truth**: `Modules/TenantAdmin/routes/admin-api.php`
**Middleware**: `TenantAdminController.php:35-40`, `TenantRoleController.php:32-35`, `PermissionsController.php`

## Tenant Roles

| #   | Operation         | Verb     | Path                 | Permission             | Service method           |
| --- | ----------------- | -------- | -------------------- | ---------------------- | ------------------------ |
| 1   | List              | `GET`    | `/tenant-roles`      | `tenant-roles.show`    | `list(query)`            |
| 2   | All (unpaginated) | `GET`    | `/tenant-roles/all`  | `tenant-roles.show`    | **not used** — see below |
| 3   | Show              | `GET`    | `/tenant-roles/{id}` | `tenant-roles.show`    | `show(id)`               |
| 4   | Create            | `POST`   | `/tenant-roles`      | `tenant-roles.create`  | `create(payload)`        |
| 5   | Update            | `PUT`    | `/tenant-roles/{id}` | `tenant-roles.update`  | `update(id, payload)`    |
| 6   | Delete            | `DELETE` | `/tenant-roles/{id}` | `tenant-roles.destroy` | `destroy(id)`            |

**#2 is deliberately unused.** It accepts only `search` — no tenant filter — so it cannot scope the
administrator form's role picker to the selected tenant (**C-002**). #1 with `?tenantId=` is used instead
(**R-207**). There is also **no** `list-dropdown` route for tenant roles.

**No export route exists for roles** (FR-018).

## Tenant Permissions

| #   | Operation | Verb  | Path                  | Permission    | Service method                       |
| --- | --------- | ----- | --------------------- | ------------- | ------------------------------------ |
| 7   | Catalogue | `GET` | `/tenant-permissions` | **auth only** | `TenantPermissionsApiService.list()` |

**#7 carries no permission middleware** (**C-009**) — only `auth:admin-api`. Any signed-in operator can read it,
which is why the role form's permission picker works even for an operator who cannot view the roles list.

This is a **different catalogue** from the platform's `/permissions`: it aggregates 42 `tenant_acl.php` files
and its keys are **not** in the generated `PermissionKey` union (**R-202**).

## Tenant Admins

| #   | Operation       | Verb     | Path                                   | Permission                  | Service method                                                        |
| --- | --------------- | -------- | -------------------------------------- | --------------------------- | --------------------------------------------------------------------- |
| 8   | List            | `GET`    | `/tenant-admins`                       | `tenant-admins.show`        | `list(query)`                                                         |
| 9   | Dropdown        | `GET`    | `/tenant-admins/list-dropdown`         | `tenant-admins.show`        | `listDropdown(search?)`                                               |
| 10  | **By tenant**   | `GET`    | **`/tenant-admins/tenant/{tenantId}`** | `tenant-admins.show`        | `listByTenant(tenantId, query)` — **already exists from feature 004** |
| 11  | Show            | `GET`    | `/tenant-admins/{id}`                  | `tenant-admins.show`        | `show(id)`                                                            |
| 12  | Create          | `POST`   | `/tenant-admins`                       | `tenant-admins.create`      | `create(payload)`                                                     |
| 13  | Update          | `PUT`    | `/tenant-admins/{id}`                  | `tenant-admins.update`      | `update(id, payload)`                                                 |
| 14  | Delete          | `DELETE` | `/tenant-admins/{id}`                  | `tenant-admins.destroy`     | `destroy(id)`                                                         |
| 15  | Deactivate      | `POST`   | `/tenant-admins/{id}/deactivate`       | **`tenant-admins.destroy`** | `deactivate(id)`                                                      |
| 16  | Restore account | `POST`   | `/tenant-admins/{id}/restore-account`  | **`tenant-admins.update`**  | `restoreAccount(id)`                                                  |

### ⚠️ Excluded — do not implement (D-004)

| Operation       | Verb   | Path                             | Why excluded                                                                 |
| --------------- | ------ | -------------------------------- | ---------------------------------------------------------------------------- |
| Export          | `POST` | `/tenant-admins/export`          | Returns a job reference, but **no status route and no download route exist** |
| Import          | `POST` | `/tenant-admins/import`          | Accepted, but no way to observe the outcome                                  |
| Import validate | `POST` | `/tenant-admins/import/validate` | Starts a preview job with **no status route** to poll                        |

Tenants and Tenant Branches both expose the full six-route job set. Tenant administrators expose three of six —
all dispatch, no retrieval. FR-018a states the exclusion in the negative so the controls cannot reappear.

## Permission traps

**#15 and #16 are gated inconsistently** (**C-008**):

- Deactivating is governed by the **delete** permission — not edit, as intuition suggests.
- Restoring is governed by the **edit** permission.

An operator with edit but not delete can restore an account but not deactivate one. FR-003 requires matching
this exactly; a comment at each call site should record why.

**#10 puts the literal segment before the identifier** — `/tenant-admins/tenant/{tenantId}`, not
`/tenant-admins/{id}/…`. Feature 004 already asserts this; that assertion must keep passing.

## Route ordering

In the tenant-admins group, `GET /{id}` (#11) is declared **after** `list-dropdown` (#9) and
`tenant/{tenantId}` (#10), so the literal segments match first. Safe.

## Request shapes

**#1 Roles list** — `tenantId` is required by the interface before rows render (**R-203**), though the platform
would accept its absence:

```
?page=1&per_page=10&tenantId=7&search=manager&sortBy=created_at&sortDirection=desc
```

**#8 Admins list** — all six filters are implemented (**R-204**):

```
?page=1&per_page=10&search=ali&tenantId=7&roleId=3&isActive=1&blocked=0&deletedByUser=0&sortBy=created_at&sortDirection=desc
```

`sortBy` is restricted to `id`, `created_at`, `updated_at`; anything else falls back silently. `sortDirection`
defaults to `desc` (**R-201**).

**#4 Role create**:

```jsonc
{
  "tenant_id": 7, // create only
  "en": { "name": "Store Manager", "description": "…" },
  "ar": { "name": "مدير المتجر" },
  "permission_type": "custom", // WORD on write; int 1|2 on read (C-005)
  "permissions": ["banners.show", "orders.update"], // tenant catalogue keys — opaque (R-202)
}
```

**#5 Role update** — identical **minus `tenant_id`**.

**#12 Admin create** — JSON, or `multipart/form-data` when `image` is present:

```jsonc
{
  "tenant_id": 7,
  "role_id": 3, // MUST belong to tenant_id (C-002)
  "name": "Ali Hassan",
  "email": "ali@acme.com", // unique WITHIN tenant 7 (C-003)
  "phone": "+201234567890", // unique within tenant 7
  "password": "…",
  "password_confirmation": "…",
  "username": "ali", // optional, unique within tenant 7
  "birth_date": "1990-04-02", // optional, before today
  "is_active": 1,
  "blocked": 0, // optional
  "address": { "address": "12 Main St", "type": 1, "latitude": 30.04, "longitude": 31.23 },
}
```

**#13 Admin update** — identical, with `password` optional. `tenant_id` **is** accepted here, so an
administrator can move between tenants — always correlated with `role_id`.

## Response envelope

List (**C1** — `data.data[]`):

```jsonc
{ "success": true, "statusCode": 200,
  "data": { "data": [ … ], "pagination": { "total": 42, "per_page": 10, "current_page": 1,
                                           "last_page": 5, "from": 1, "to": 10 } } }
```

Mutations (#4–#6, #12–#16) are **message-only** — no `data` body. `undefined` is success.

## Status codes

| Code  | Where               | Handling                                                                                                              |
| ----- | ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `422` | Role create/update  | Map onto `tenant_id`, `permission_type`, `permissions`, `{locale}.name`, `{locale}.description`                       |
| `422` | Admin create/update | Map onto `tenant_id`, `role_id`, `name`, `email`, `phone`, `username`, `birth_date`, `password`, `image`, `address.*` |
| `422` | Duplicate role name | Global per locale, **not** per tenant (**C-004**) — surface the message as-is                                         |
| `404` | Unknown id          | Not-found state — **never** a logout                                                                                  |
| `403` | Missing permission  | Toast — **never** a logout                                                                                            |
| `429` | Throttled           | Cooldown with retry                                                                                                   |

## Fields advertised but never populated

| Endpoint            | Field                                                                                                                                                                      | Reason                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| #8 Admin list       | `username`, `phone`, `email_verified_at`, `phone_verified_at`, `deleted_by_user_at`, `last_login_at`, `last_failed_login_at`, `login_attempts`, `created_at`, `updated_at` | `indexSelected()` omits the columns (**C-001**). All present and correct on #11                    |
| #1 **and** #3 Roles | `tenant`, `tenant_id`                                                                                                                                                      | Emitted by neither representation, even though the controller eager-loads the relation (**C-007**) |

Because `deleted_by_user_at` is detail-only, the **restore action cannot be offered from a list row** — only
from the detail screen.

## Permission notes

`tenant-admins.show` gates #8, #9, #10 and #11 — including the by-tenant listing feature 004's owners editor
depends on.

`tenant-roles.*` and `tenant-admins.*` are **platform** permission keys from the generated union. The keys
_inside_ a role's `permissions` array are **tenant** catalogue keys and are not in that union (**R-202**). Never
conflate the two.
