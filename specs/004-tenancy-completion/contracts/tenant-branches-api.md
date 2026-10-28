# Contract: Tenant Branches, Working Hours & Owners API

**Guard**: `admin-api` (JWT bearer) · **Base**: `/api/admin/v1`
**Route source of truth**: `Modules/Tenant/routes/admin-api.php`
**Middleware source**: `TenantBranchController.php:44-49`, `TenantController.php:47-53`

Every row was read from the route file. The service specs assert each path **and verb**.

## Tenant Branches

| #   | Operation              | Verb     | Path                                            | Permission                | Service method                   |
| --- | ---------------------- | -------- | ----------------------------------------------- | ------------------------- | -------------------------------- |
| 1   | List                   | `GET`    | `/tenant-branches`                              | `tenant-branches.show`    | `list(query)`                    |
| 2   | Dropdown               | `GET`    | `/tenant-branches/list-dropdown`                | `tenant-branches.show`    | `listDropdown(search?)`          |
| 3   | **By tenant**          | `GET`    | **`/tenant-branches/tenant/{tenantId}`**        | `tenant-branches.show`    | `listByTenant(tenantId, query)`  |
| 4   | Show                   | `GET`    | `/tenant-branches/{id}`                         | `tenant-branches.show`    | `show(id)`                       |
| 5   | Create                 | `POST`   | `/tenant-branches`                              | `tenant-branches.create`  | `create(payload)`                |
| 6   | Update                 | `PUT`    | `/tenant-branches/{id}`                         | `tenant-branches.update`  | `update(id, payload)`            |
| 7   | Delete                 | `DELETE` | `/tenant-branches/{id}`                         | `tenant-branches.destroy` | `destroy(id)`                    |
| 8   | Start export           | `POST`   | `/tenant-branches/export`                       | `tenant-branches.export`  | `startExport(filters)`           |
| 9   | Export status          | `GET`    | `/tenant-branches/export/{job}/status`          | `tenant-branches.export`  | `exportStatus(jobId)`            |
| 10  | Export download        | `GET`    | `/tenant-branches/export/{job}/download`        | `tenant-branches.export`  | `downloadExport(jobId)` → blob   |
| 11  | Import                 | `POST`   | `/tenant-branches/import`                       | `tenant-branches.import`  | `startImport(payload)`           |
| 12  | Import validate        | `POST`   | `/tenant-branches/import/validate`              | `tenant-branches.import`  | `startImportValidation(payload)` |
| 13  | Import validate status | `GET`    | `/tenant-branches/import/validate/{job}/status` | `tenant-branches.import`  | `importValidationStatus(jobId)`  |

**There is no `toggle-is-active` route.** Branches have no active state at all (**R-105**).

## Tenant sub-resources (on `TenantsApiService`)

| #   | Operation            | Verb  | Path                                     | Permission       | Service method                    |
| --- | -------------------- | ----- | ---------------------------------------- | ---------------- | --------------------------------- |
| 14  | Update working hours | `PUT` | **`/tenants/update-working-hours/{id}`** | `tenants.update` | `updateWorkingHours(id, payload)` |
| 15  | Update owners        | `PUT` | **`/tenants/update-owners/{id}`**        | `tenants.update` | `updateOwners(id, payload)`       |

## Borrowed from feature 005 (read-only)

| #   | Operation               | Verb  | Path                               | Permission           | Service method                          |
| --- | ----------------------- | ----- | ---------------------------------- | -------------------- | --------------------------------------- |
| 16  | Tenant's administrators | `GET` | `/tenant-admins/tenant/{tenantId}` | `tenant-admins.show` | `TenantAdminsApiService.listByTenant()` |

Feature 005 owns this service and must **extend** it, not replace it (**R-103**, **OPEN-13**).

## ⚠️ Three segment orderings in one module

This is the highest-risk area of the feature. The Tenant module uses three different conventions:

| Convention                          | Example                              | Used by         |
| ----------------------------------- | ------------------------------------ | --------------- |
| Identifier **then** action          | `/tenants/{id}/toggle-is-active`     | Feature 003     |
| Action **then** identifier          | `/tenants/update-working-hours/{id}` | **#14, #15**    |
| Literal segment **then** identifier | `/tenant-branches/tenant/{tenantId}` | **#3**, and #16 |

A clone that assumes `${resourcePath}/${id}/${action}` — the shape `CrudApiService.toggleActive()` uses —
will 404 on #3, #14, #15 and #16. All four paths are asserted verbatim in the service specs.

`CrudApiService` has **no method shape** for conventions two and three. #3, #14, #15 and #16 are hand-written
methods with explicit paths.

## Route ordering

Within the tenant-branches group, `GET /{id}` (#4) is declared **after** `list-dropdown` (#2) and
`tenant/{tenantId}` (#3), so the literal segments match first. Safe.

## Request shapes

**#1 List** — query params. Only two filters are applied (**B-004**):

```
?page=2&per_page=10&search=downtown&tenantId=7
```

`createdBetween`, `createdBy` and `updatedBy` must **never** be sent — the platform accepts and discards them.
No `sortBy`/`sortDirection` (**A-001**).

**#3 By tenant** — same query params **minus `tenantId`**, which is in the path.

**#5 Create**:

```jsonc
{
  "tenant_id": 7, // create only
  "en": { "name": "Downtown Store" },
  "ar": { "name": "متجر وسط المدينة" },
  "address": {
    "address": "12 Main St", // required, max 5000
    "latitude": 30.0444, // required, -90..90
    "longitude": 31.2357, // required, -180..180
  },
  "phone": "+201234567890", // optional
  "email": "downtown@acme.com", // optional
}
```

**#6 Update** — identical **minus `tenant_id`**, stripped by the payload mapper.

**#14 Working hours** — all seven days, always:

```jsonc
{
  "working_days": [
    { "day": 1, "is_open": 1, "slots": [{ "from": "09:00", "to": "17:00" }] },
    { "day": 2, "is_open": 0, "slots": [] },
    // … all seven
  ],
}
```

`from`/`to` are `HH:mm` — 24-hour, no seconds.

**#15 Owners** — replace-all, empty allowed:

```jsonc
{ "owner_ids": [4, 9] }
```

An empty array is accepted by the platform and represents a valid zero-owner set (corrected **B-003**).

## Response envelope

List (**C1** — `data.data[]`):

```jsonc
{
  "success": true,
  "statusCode": 200,
  "data": {
    "data": [/* BaseTenantBranchResource */],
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

Mutations (#5–#7, #14, #15) are **message-only** — no `data` body. `undefined` is success (FR-027).

## Status codes

| Code  | Where                                       | Handling                                                             |
| ----- | ------------------------------------------- | -------------------------------------------------------------------- |
| `422` | Create/update validation                    | Map onto `tenant_id`, `{locale}.name`, `address.*`, `phone`, `email` |
| `422` | Duplicate branch name                       | Map onto that locale's name field (FR-024)                           |
| `404` | Unknown id; unknown or other-operator's job | Not-found state or toast — **never** a logout                        |
| `400` | Zero-match export                           | Show message; start **no** polling                                   |
| `403` | Missing permission                          | Toast — **never** a logout                                           |
| `429` | Throttled                                   | Cooldown affordance with retry                                       |

## Fields advertised but never populated

| Endpoint                | Field                                        | Reason                                                                              |
| ----------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------- |
| #1 List **and** #4 Show | `phone`, `email`, `created_at`, `updated_at` | Both `indexSelected()` and `showSelected()` return `['id','tenant_id']` (**B-001**) |

Relations (`tenant`, `address`, `created_by`, `updated_by`) are eager-loaded and **do** arrive on both.

## Permission notes

`tenants.update` gates **both** #14 and #15 — there is no dedicated working-hours or owners permission. Do not
invent one (FR-003).

The owners editor additionally needs `tenant-admins.show` to populate its candidate list (#16). An operator
holding `tenants.update` but not `tenant-admins.show` cannot use it; the editor must say so rather than
render empty (FR-045, **R-103**).
