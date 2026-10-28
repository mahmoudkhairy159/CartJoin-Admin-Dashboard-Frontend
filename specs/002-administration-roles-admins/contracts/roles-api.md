# Contract: Roles & Permissions API

**Guard**: `admin-api` (JWT bearer) · **Base**: `/api/admin/v1`
**Route source of truth**: `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Admin/routes/admin-api.php:29-37`
**Permission middleware**: `Modules/Admin/App/Http/Controllers/RoleController.php:38-42`

Frontend service: `src/app/features/roles/services/roles-api.service.ts` extending `CrudApiService<Role>`
with `resourcePath = 'roles'`.

`X-Tenant-ID` is **never** sent. Roles are platform-scoped and carry no `tenant_id`.

---

## Endpoint table

| #   | Method   | Path                   | Permission      | Success            | Service method                      |
| --- | -------- | ---------------------- | --------------- | ------------------ | ----------------------------------- |
| 1   | `GET`    | `/permissions`         | auth only       | `200`              | `PermissionsApiService.catalogue()` |
| 2   | `GET`    | `/roles`               | `roles.show`    | `200` paginated    | `list(query)`                       |
| 3   | `GET`    | `/roles/list-dropdown` | auth only       | `200` paginated    | `listDropdown(search?)`             |
| 4   | `GET`    | `/roles/list`          | auth only       | `200` array        | `listAll()`                         |
| 5   | `GET`    | `/roles/{id}`          | `roles.show`    | `200`              | `show(id)`                          |
| 6   | `POST`   | `/roles`               | `roles.create`  | `201` message-only | `create(payload)`                   |
| 7   | `PUT`    | `/roles/{id}`          | `roles.update`  | `200` message-only | `update(id, payload)`               |
| 8   | `DELETE` | `/roles/{id}`          | `roles.destroy` | `200` message-only | `destroy(id)`                       |

> **#7 is `PUT`, not `POST`.** The inherited `CrudApiService.update()` currently POSTs; it is
> corrected to `PUT` as part of this feature (research R3). Roles never send multipart.

> **#3 and #4 sit outside the permission middleware** — `RoleController` applies `roles.show` only
> to `index` and `show`. An actor with `admins.create` but not `roles.show` can still populate the
> admin form's role picker. Do not gate the picker on `roles.show`.

> **Roles have no export endpoint.** No export button on any roles screen (FR-044).

---

## 1. `GET /permissions`

Returns the ACL catalogue for the role editor — **not** the signed-in actor's grants (those live on
`admin.role` from login).

**Response** — an **object keyed by resource slug**, ordered by `sort`
(`Core::getACL()` uses `Collection::sortBy`, which preserves string keys):

```jsonc
{
  "success": true,
  "statusCode": 200,
  "data": {
    "roles": {
      "name": "Roles", // already localized server-side
      "sort": 10,
      "permissions": [
        { "key": "roles.show", "name": "Show" },
        { "key": "roles.create", "name": "Create" },
      ],
    },
    "admins": { "name": "Admins", "sort": 11, "permissions": [/* 8 entries */] },
    // …41 module groups, 223 keys total
  },
}
```

Parse as `PermissionCatalogue = Record<string, PermissionCatalogueGroup>`. Sort groups by `sort`,
keep the slug. Render `name` verbatim — it is already translated. Fall back to the raw `key` when a
label is missing; never hide an unlabelled permission (research R6). Cached per session.

---

## 2. `GET /roles`

**Query**: `page`, `per_page` (default 10), `search`.
`RolesFilter::search` matches the **translated name** via `whereTranslationLike`. No other filter and
**no sort parameter** exists (research R1).

**Response** — `RoleCollection`, normalized by `ApiClient` to `Paginated<Role>`:

```jsonc
{
  "success": true,
  "statusCode": 200,
  "data": {
    "data": [
      {
        "id": 1,
        "name": "Super Admin",
        "description": null,
        "permission_type": 1,
        "permissions": null,
        "admins_count": 3,
      },
    ],
    "pagination": {
      "total": 4,
      "per_page": 10,
      "current_page": 1,
      "last_page": 1,
      "from": 1,
      "to": 4,
    },
  },
}
```

`permission_type` is the **int** `1` (ALL) or `2` (CUSTOM) — contract C2.
`permissions` is `null` for an ALL role.

---

## 3. `GET /roles/list-dropdown`

**Query**: `search`, `per_page` (default 10 — request `100` for the picker).
**Response**: `Paginated<DropdownOption>` (`{ id, name }`).

See research R15 on verifying `name` is populated; fall back to #4 if blank.

## 4. `GET /roles/list`

Unpaginated `BaseRoleResource[]` with `admins_count`. Response `data` is a **plain array**, so
`ApiClient` returns it as-is (no `pagination` key → no normalization).

---

## 5. `GET /roles/{id}`

**Response** — `RoleResource`: `Role` fields plus `translations[]`; `created_by`/`updated_by` only
when eager-loaded (`showWith()` returns `[]`, so absent in practice).

```jsonc
{
  "data": {
    "id": 2,
    "name": "Catalog Manager",
    "description": "Manages the catalog",
    "permission_type": 2,
    "permissions": ["catalog.products.show", "brands.show"],
    "admins_count": 2,
    "translations": [
      { "id": 3, "role_id": 2, "locale": "en", "name": "Catalog Manager", "description": "…" },
      { "id": 4, "role_id": 2, "locale": "ar", "name": "…", "description": "…" },
    ],
  },
}
```

**Errors**: `404` unknown id → not-found state, never a logout.

---

## 6/7. `POST /roles` · `PUT /roles/{id}`

**Request body** (`StoreRoleRequest` / `UpdateRoleRequest`, JSON):

```jsonc
{
  "en": { "name": "Catalog Manager", "description": "Manages the catalog" },
  "ar": { "name": "مدير الكتالوج", "description": "…" },
  "permission_type": "custom", // STRING on write
  "permissions": ["catalog.products.show", "brands.show"],
}
```

- `permission_type` is `"all" | "custom"` — sending the int fails `in:all,custom`.
- Omit `permissions` entirely when `"all"` (the service nulls it anyway).
- `description` omitted or `null` when blank — `min:6` applies only to a present value.

**Success**: `201` (create) / `200` (update), **message-only** — no `data` (research R8).
`ApiClient.unwrap` returns `undefined`; that is success. Toast local copy, navigate to the list.

**Errors**:

| Status | Cause                                                                                               | Handling                                                                                                                                                                                             |
| ------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `422`  | validation                                                                                          | Map to fields. Keys are dotted: `en.name`, `ar.name`, `en.description`, `permission_type`, `permissions`. Nested `FormGroup` makes `form.get('en.name')` resolve with no alias table (research R14). |
| `403`  | `AdminPrivilegeDeniedException` — actor may not grant `all`, or may not grant keys beyond their own | Inline message from `error.message`; stay on form; stay signed in                                                                                                                                    |
| `404`  | unknown id on update                                                                                | Not-found state                                                                                                                                                                                      |

---

## 8. `DELETE /roles/{id}`

Behind a confirm dialog. Delete control **hidden for `id === 1`** (`Role::SUPER_ADMIN_ID`).

**Errors** — note these are `400`, **not** `403`/`422` (research R11):

| Status | Cause                         | Message content                           |
| ------ | ----------------------------- | ----------------------------------------- |
| `400`  | super-admin role (`id === 1`) | `roles.cannot-delete-super-admin`         |
| `400`  | `RoleInUseException`          | includes the assigned-administrator count |
| `403`  | privilege refusal             | server message                            |
| `404`  | unknown id                    | not-found                                 |

The `400` body has `message` but no `errors`; display `error.message` verbatim — already localized
and count-interpolated. Check order server-side: super-admin → not-found → in-use → delete.

---

## Service test assertions (Constitution II)

```ts
list()          → GET    'roles'                     params page, per_page, search
listDropdown()  → GET    'roles/list-dropdown'
listAll()       → GET    'roles/list'
show(2)         → GET    'roles/2'
create(p)       → POST   'roles'                     body.permission_type === 'custom' (string)
update(2, p)    → PUT    'roles/2'                   ← asserts the verb correction
destroy(2)      → DELETE 'roles/2'
catalogue()     → GET    'permissions'
```

Also assert: a parsed list row carries `permission_type === 2` (**int**) while a create payload
carries `'custom'` (**string**); an `all` payload omits `permissions`; `search` is dropped from the
query string when empty.
