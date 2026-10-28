# Contract: Tenants API

**Guard**: `admin-api` (JWT bearer) · **Base**: `/api/admin/v1`
**Route source of truth**: `Modules/Tenant/routes/admin-api.php`
**Middleware source**: `Modules/Tenant/App/Http/Controllers/Admin/TenantController.php:47-53`

Every row below was read from the route file, not from prose. The service spec asserts each path **and verb**.

## In-scope endpoints

| #   | Operation              | Verb      | Path                                    | Permission        | Service method                   |
| --- | ---------------------- | --------- | --------------------------------------- | ----------------- | -------------------------------- |
| 1   | List                   | `GET`     | `/tenants`                              | `tenants.show`    | `list(query)`                    |
| 2   | Dropdown               | `GET`     | `/tenants/list-dropdown`                | auth only         | `listDropdown(search?)`          |
| 3   | Show                   | `GET`     | `/tenants/{id}`                         | `tenants.show`    | `show(id)`                       |
| 4   | Create                 | `POST`    | `/tenants`                              | `tenants.create`  | `create(payload)`                |
| 5   | Update                 | `PUT`     | `/tenants/{id}`                         | `tenants.update`  | `update(id, payload)`            |
| 6   | Delete                 | `DELETE`  | `/tenants/{id}`                         | `tenants.destroy` | `destroy(id)`                    |
| 7   | Toggle active          | **`PUT`** | `/tenants/{id}/toggle-is-active`        | `tenants.update`  | `toggleActive(id)`               |
| 8   | Start export           | `POST`    | `/tenants/export`                       | `tenants.export`  | `startExport(filters)`           |
| 9   | Export status          | `GET`     | `/tenants/export/{job}/status`          | `tenants.export`  | `exportStatus(jobId)`            |
| 10  | Export download        | `GET`     | `/tenants/export/{job}/download`        | `tenants.export`  | `downloadExport(jobId)` → blob   |
| 11  | Import                 | `POST`    | `/tenants/import`                       | `tenants.import`  | `startImport(payload)`           |
| 12  | Import validate        | `POST`    | `/tenants/import/validate`              | `tenants.import`  | `startImportValidation(payload)` |
| 13  | Import validate status | `GET`     | `/tenants/import/validate/{job}/status` | `tenants.import`  | `importValidationStatus(jobId)`  |

## Deferred endpoints — **must not be called** (D-001)

| Operation            | Verb  | Path                                 | Why excluded                        |
| -------------------- | ----- | ------------------------------------ | ----------------------------------- |
| Update working hours | `PUT` | `/tenants/update-working-hours/{id}` | No read path; User Story 4 deferred |
| Update owners        | `PUT` | `/tenants/update-owners/{id}`        | No read path; User Story 5 deferred |

Note both place the **action segment before the identifier** — unlike #7, which puts `{id}` first. When these
return, a naive `${id}/update-working-hours` will 404 (**R-007**).

## Verb traps

- **#7 is `PUT`, not `PATCH`.** The `CrudApiService` default is `PATCH` (correct for 9 other resources).
  `TenantsApiService` must pass `{ toggleActiveVerb: 'PUT' }`. Admins overrides to `POST` + `toggle-status`;
  Tenants overrides the verb only and keeps the default path.
- **#5 cannot carry a file.** An image-bearing update goes through `updateMultipart()`, which sets
  `_method: 'PUT'` and POSTs to `/tenants/{id}` (**R-003**).
- **Route ordering is safe.** `GET /{id}` is declared last, after `/list-dropdown`, `/export/*` and `/import/*`,
  so the literal segments match first (**R-006**).

## Request shapes

**#1 List** — query params. `per_page` snake_case; the three filters camelCase. No `sortBy`/`sortDirection`
(**A-001**). No `tenantId` — the tenant _is_ the scope.

```
?page=2&per_page=10&search=acme&type=1&isActive=1
```

**#4 Create** — JSON, or `multipart/form-data` when `image` is present.

```jsonc
{
  "en": { "name": "Acme Storefront" },
  "ar": { "name": "أكمي" },
  "code": "acme-01", // create only, nullable, unique
  "type": 1, // required int, 1-6
  "is_active": 1, // required 0|1
  "email": "ops@acme.com", // nullable, unique
  "phone": "+201234567890", // required, ^\+\d{10,15}$, unique
  "image": "<file>", // optional, max 15000 KB
}
```

**#5 Update** — identical **minus `code`**, which must be stripped by the payload mapper.

## Response envelope

List (**C1** — `data.data[]`, not `data.items[]`):

```jsonc
{
  "success": true,
  "statusCode": 200,
  "data": {
    "data": [/* BaseTenantResource */],
    "pagination": {
      "total": 42,
      "per_page": 10,
      "current_page": 1,
      "last_page": 5,
      "from": 1,
      "to": 10,
    },
  },
}
```

`ApiClient` normalizes this to `Paginated<T>` already.

Mutations (#4–#7) are **message-only** — no `data` body. `undefined` is success; do not depend on a returned
identifier (FR-029).

## Status codes

| Code  | Where                                                 | Handling                                                                |
| ----- | ----------------------------------------------------- | ----------------------------------------------------------------------- |
| `422` | Create/update validation                              | Map onto `code`, `email`, `phone`, `type`, `is_active`, `{locale}.name` |
| `404` | Unknown id; unknown or other-operator's export job    | Not-found state or toast — **never** a logout                           |
| `400` | Zero-match export (`no_tenants_found`); failed toggle | Show message; for export, start **no** polling                          |
| `403` | Missing permission                                    | Toast — **never** a logout                                              |
| `429` | Throttled                                             | Cooldown affordance with retry                                          |

## Fields that are advertised but never populated

| Endpoint | Field                                                                                             | Reason                                                              |
| -------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| #1 List  | `email`, `phone`, `updated_at`                                                                    | `indexSelected()` omits the columns (**R-001**)                     |
| #3 Show  | `working_hours`, `working_days`, `day_off`, `owners`, `tenant_admins`, `created_by`, `updated_by` | `showWith()` returns `[]`, so every `whenLoaded()` branch is absent |

`translations` on #3 is **not** in this table — it is unconditional and always arrives (**R-002**).

## Permission notes

`tenants.update` gates update, toggle, working-hours **and** owners. There is no `tenants.toggle` key — do not
invent one (FR-003).

`tenants.act-as` and `tenants.cross-tenant` exist in the ACL catalogue and in the generated `PermissionKey` union
but back **no route**. No control in this feature may check them (FR-067); `tenants.permissions.ts` omits them,
and that omission is the enforcement.
