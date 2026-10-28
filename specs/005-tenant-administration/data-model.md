# Phase 1 Data Model: Tenant Administration — Roles & Tenant Admins

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Date**: 2026-08-21

Shapes from `BaseTenantRoleResource`, `TenantRoleResource`, `TenantAdminResource`,
`TenantAdminAddressResource`, `StoreTenantAdminRequest`, `UpdateTenantAdminRequest`,
`StoreTenantRoleRequest`, `UpdateTenantRoleRequest`, `TenantAdminFilter`, `TenantRoleFilter`.

---

## `TenantPermissionKey`

```ts
/** Opaque. NOT the generated PermissionKey — a different catalogue entirely (R-202). */
export type TenantPermissionKey = string;
```

**Never** import from or assign to `@core/authorization/permission-keys`. The two catalogues overlap in
spelling — `banners.show` exists in both, meaning different things — so the compiler cannot catch a mix-up if
the types are conflated. Declared in `features/tenant-roles/models/` with a comment pointing at **R-202**.

## `TenantRoleListItem` — one row of `GET /tenant-roles`

| Field                          | Type                            | Notes                                                                                                                                                        |
| ------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                           | `number`                        |                                                                                                                                                              |
| `name`                         | `string`                        | Current locale's translation                                                                                                                                 |
| `description`                  | `string \| null`                | Current locale's translation                                                                                                                                 |
| `permission_type`              | `1 \| 2`                        | **Int on read** — 1 = ALL, 2 = CUSTOM (**C-005**)                                                                                                            |
| `permissions`                  | `TenantPermissionKey[] \| null` | `null` when `permission_type` is 1                                                                                                                           |
| `admins_count`                 | `number`                        | From `withCount(['tenantAdmins'])`                                                                                                                           |
| ~~`tenant`~~ / ~~`tenant_id`~~ | —                               | **Absent.** Neither is emitted, on list _or_ detail (**C-007**). Do not model either — the list is scoped by a required tenant selection instead (**R-203**) |

## `TenantRole` — `GET /tenant-roles/{id}`

Everything above, plus:

| Field                       | Type                                                                 |
| --------------------------- | -------------------------------------------------------------------- |
| `created_at` / `updated_at` | `string`                                                             |
| `translations`              | `TenantRoleTranslation[]` — always present, source for the edit form |

Still **no** tenant reference.

### `TenantRoleTranslation`

| Field         | Type             |
| ------------- | ---------------- |
| `locale`      | `'en' \| 'ar'`   |
| `name`        | `string`         |
| `description` | `string \| null` |

## `TenantRoleCreatePayload`

| Field                  | Required        | Rule                                                                              |
| ---------------------- | --------------- | --------------------------------------------------------------------------------- |
| `tenant_id`            | Yes             | Must exist                                                                        |
| `{locale}.name`        | Yes, per locale | `required, string, max:255`, **unique per locale across ALL tenants** (**C-004**) |
| `{locale}.description` | No              | `nullable, string, min:3, max:5000`                                               |
| `permission_type`      | Yes             | **`'all'` or `'custom'` — a word on write, an int on read** (**C-005**)           |
| `permissions`          | When custom     | `array`, required if `permission_type` is `custom`                                |

## `TenantRoleUpdatePayload`

Identical **minus `tenant_id`**, which has no rule in the update request (**C-006**, FR-011). Stripped by the
payload mapper, not merely hidden.

Name uniqueness on update excludes the role being edited.

## `TenantAdminListItem` — one row of `GET /tenant-admins`

The list query selects
`['id','tenant_id','birth_date','role_id','name','email','image','is_active','blocked']`, and eager-loads
`role` only.

| Field                                                                 | Type                 | Notes                                                        |
| --------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------ |
| `id`                                                                  | `number`             |                                                              |
| `tenant_id`                                                           | `number`             | **Present** — the key the tenant lookup resolves (**R-203**) |
| `role_id`                                                             | `number`             |                                                              |
| `name`                                                                | `string`             |                                                              |
| `email`                                                               | `string`             |                                                              |
| `birth_date`                                                          | `string \| null`     |                                                              |
| `image_url`                                                           | `string \| null`     | Accessor over the selected `image` column                    |
| `is_active`                                                           | `0 \| 1`             |                                                              |
| `blocked`                                                             | `0 \| 1`             |                                                              |
| `role`                                                                | `TenantRoleListItem` | Eager-loaded — populated                                     |
| ~~`username`~~, ~~`phone`~~                                           | —                    | **Always `null`** — not selected (**C-001**)                 |
| ~~`email_verified_at`~~, ~~`phone_verified_at`~~                      | —                    | **Always `null`** — same                                     |
| ~~`deleted_by_user_at`~~                                              | —                    | **Always `null`** — same                                     |
| ~~`last_login_at`~~, ~~`last_failed_login_at`~~, ~~`login_attempts`~~ | —                    | **Always `null`** — same                                     |
| ~~`created_at`~~, ~~`updated_at`~~                                    | —                    | **Always `null`** — same                                     |

Omit every struck field from `TenantAdminListItem`. They exist on the detail type only.

**No `tenant` object.** `indexWith()` is overridden to `['role']`, replacing `BaseController`'s default
`['tenant']`, so the relation is never loaded. FR-021's tenant _name_ comes from the cached lookup.

## `TenantAdmin` — `GET /tenant-admins/{id}`

The controller declares no `showSelected()` override, so the full row loads. Every struck field above **is**
populated here, plus:

| Field     | Type                         | Notes                                           |
| --------- | ---------------------------- | ----------------------------------------------- |
| `address` | `TenantAdminAddress \| null` | Eager-loaded via `showWith(['role','address'])` |
| `role`    | `TenantRole`                 | Eager-loaded                                    |

Still **no** `tenant` object — `showWith()` is also overridden, dropping the default `['tenant']`. The detail
screen resolves the tenant name from the same cached lookup.

## `TenantAdminAddress`

| Field                                 | Type                     | Writable?                                                     |
| ------------------------------------- | ------------------------ | ------------------------------------------------------------- |
| `type`                                | `TenantAdminAddressType` | Yes — `1..4`                                                  |
| `label`                               | `string \| null`         | Yes, ≤ 255                                                    |
| `phone`                               | `string \| null`         | Yes, ≤ 255                                                    |
| `address`                             | `string`                 | Yes — **required once any address field is supplied**, ≤ 5000 |
| `latitude`                            | `number \| null`         | Yes — −90..90                                                 |
| `longitude`                           | `number \| null`         | Yes — −180..180                                               |
| `city_id` / `state_id` / `country_id` | `number \| null`         | Yes                                                           |
| `postal_code`                         | `string \| null`         | Yes, ≤ 255                                                    |

Unlike the branch address in feature 004, **every field here is writable** — the tenant-admin requests accept
the full set.

## `TenantAdminCreatePayload`

| Field        | Required | Rule                                                                                |
| ------------ | -------- | ----------------------------------------------------------------------------------- |
| `tenant_id`  | Yes      | Must exist                                                                          |
| `role_id`    | Yes      | Must exist **and belong to `tenant_id`** (**C-002**, **R-207**)                     |
| `name`       | Yes      | `string, min:3, max:256`                                                            |
| `email`      | Yes      | `email, max:255`, **unique within the tenant** (**C-003**)                          |
| `phone`      | Yes      | `^\+\d{10,15}$`, **unique within the tenant**                                       |
| `password`   | Yes      | `min:8`, `confirmed`, at least one lowercase, uppercase, digit and non-alphanumeric |
| `username`   | No       | `nullable, min:3, max:256`, **unique within the tenant**                            |
| `birth_date` | No       | `nullable, date, before:today`                                                      |
| `image`      | No       | `image`, mimes `jpeg,png,jpg,svg`, **max 15000 KB = 15,360,000 bytes**              |
| `is_active`  | No       | `nullable, in:0,1`                                                                  |
| `blocked`    | No       | `nullable, in:0,1`                                                                  |
| `address.*`  | No       | As above; `address.address` required once any address key is present                |

## `TenantAdminUpdatePayload`

Identical, except **`password` becomes `nullable`** — the policy applies only when supplied. `tenant_id` **is**
accepted on update, so an administrator can be moved between tenants — always correlated with `role_id`
(**A-004**).

Uniqueness rules ignore the record being edited.

## Validation Summary

| Field             | Client-side, before submit                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `tenant_id`       | Required on both role and admin forms (role: create only)                                      |
| `role_id`         | Required; options restricted to the selected tenant's roles                                    |
| `{locale}.name`   | Present, ≤ 255. Uniqueness **not** reproduced client-side (**C-003**, **C-004**)               |
| `name`            | Present, 3–256                                                                                 |
| `email`           | Present, well-formed, ≤ 255                                                                    |
| `phone`           | Present, `^\+\d{10,15}$` — reuse `shared/validators/phone-e164.validator`                      |
| `username`        | When present, 3–256                                                                            |
| `birth_date`      | When present, strictly before today                                                            |
| `password`        | Create: required. Edit: optional. Policy — reuse `shared/validators/password-policy.validator` |
| `image`           | ≤ 15,360,000 bytes; `jpeg/png/jpg/svg`                                                         |
| `permission_type` | Selected; `permissions` non-empty when `custom`                                                |
| `address.address` | Required once any address field is filled                                                      |

422 keys map onto: `tenant_id`, `role_id`, `name`, `email`, `phone`, `username`, `birth_date`, `password`,
`image`, `permission_type`, `permissions`, `{locale}.name`, `{locale}.description`, `address.*`.

## `TenantRoleListQuery`

| Param              | Case  | Type                                   | Notes                                                    |
| ------------------ | ----- | -------------------------------------- | -------------------------------------------------------- |
| `page`, `per_page` | snake | `number`                               |                                                          |
| `search`           | camel | `string`                               | Implemented (**R-204**)                                  |
| `tenantId`         | camel | `number`                               | Implemented; **required before rows render** (**R-203**) |
| `sortBy`           | camel | `'id' \| 'created_at' \| 'updated_at'` | **R-201**                                                |
| `sortDirection`    | camel | `'asc' \| 'desc'`                      | Defaults to `desc`                                       |

## `TenantAdminListQuery`

| Param                      | Case  | Type     |
| -------------------------- | ----- | -------- |
| `page`, `per_page`         | snake | `number` |
| `search`                   | camel | `string` |
| `tenantId`                 | camel | `number` |
| `roleId`                   | camel | `number` |
| `isActive`                 | camel | `0 \| 1` |
| `blocked`                  | camel | `0 \| 1` |
| `deletedByUser`            | camel | `0 \| 1` |
| `sortBy` / `sortDirection` | camel | As above |

All six filters are implemented (**R-204**) — unlike feature 004's branches.

## `TenantPermissionGroup` — the catalogue

Identical in shape to the platform catalogue, so `permission-matrix` consumes it unchanged (**R-205**).

| Field         | Type                                                            |
| ------------- | --------------------------------------------------------------- |
| `name`        | `string` — a **translation key**, not readable copy             |
| `sort`        | `number`                                                        |
| `permissions` | `{ key: TenantPermissionKey; name?: string; label?: string }[]` |

## `TenantLookup` — derived, not a wire type

Session-cached projection of the tenant dropdown, used to give administrator rows a tenant name (**R-203**).

| Member     | Signature                             |
| ---------- | ------------------------------------- |
| `nameFor`  | `(id: number) => string \| undefined` |
| `imageFor` | `(id: number) => string \| undefined` |

One request per session. An unknown id degrades to a placeholder rather than throwing.

## State Transitions

`TenantAdmin` has three lifecycle actions, each separately permissioned:

```
active ──deactivate (tenant-admins.destroy)──> inactive
self-deleted ──restore-account (tenant-admins.update)──> active
any ──destroy (tenant-admins.destroy)──> removed
```

Note the asymmetry (**C-008**): deactivate is gated on **delete**, restore on **edit**. Restore is offered only
when `deleted_by_user_at` is set — which is a **detail-only** field (**C-001**), so the action cannot be offered
from a list row.

`TenantRole` has no state transitions.
