# Contract: Admins API

**Guard**: `admin-api` (JWT bearer) · **Base**: `/api/admin/v1`
**Route source of truth**: `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Admin/routes/admin-api.php:41-58`
**Permission middleware**: `Modules/Admin/App/Http/Controllers/AdminController.php:35-43`

Frontend service: `src/app/features/admins/services/admins-api.service.ts` extending
`CrudApiService<Administrator>` with `resourcePath = 'admins'`.

`X-Tenant-ID` is **never** sent. Administrators are platform-scoped and carry no `tenant_id`.

---

## Endpoint table

| #   | Method                | Path                                   | Permission          | Success            | Service method                   |
| --- | --------------------- | -------------------------------------- | ------------------- | ------------------ | -------------------------------- |
| 1   | `GET`                 | `/admins`                              | `admins.show`       | `200` paginated    | `list(query)`                    |
| 2   | `GET`                 | `/admins/list-dropdown`                | auth only           | `200` paginated    | `listDropdown(search?)`          |
| 3   | `GET`                 | `/admins/{id}`                         | `admins.show`       | `200`              | `show(id)`                       |
| 4   | `POST`                | `/admins`                              | `admins.create`     | `201` message-only | `create(payload)`                |
| 5   | `PUT` \| `POST`+spoof | `/admins/{id}`                         | `admins.update`     | `200` message-only | `update(id, payload)`            |
| 6   | `DELETE`              | `/admins/{id}`                         | `admins.destroy`    | `200` message-only | `destroy(id)`                    |
| 7   | `POST`                | `/admins/{id}/deactivate`              | `admins.deactivate` | `200` message-only | `deactivate(id)`                 |
| 8   | `POST`                | `/admins/{id}/reactivate`              | `admins.reactivate` | `200` message-only | `reactivate(id)`                 |
| 9   | `POST`                | `/admins/{id}/toggle-status`           | **`admins.update`** | `200` message-only | `toggleStatus(id)`               |
| 10  | `POST`                | `/admins/export`                       | `admins.export`     | `202`              | `startExport(filters)`           |
| 11  | `GET`                 | `/admins/export/{job}/status`          | `admins.export`     | `200`              | `exportStatus(jobId)`            |
| 12  | `GET`                 | `/admins/export/{job}/download`        | `admins.export`     | `200` file stream  | `downloadExport(jobId)`          |
| 13  | `POST`                | `/admins/import`                       | `admins.import`     | `200`              | `startImport(payload)`           |
| 14  | `POST`                | `/admins/import/validate`              | `admins.import`     | `200`              | `startImportValidation(payload)` |
| 15  | `GET`                 | `/admins/import/validate/{job}/status` | `admins.import`     | `200`              | `importValidationStatus(jobId)`  |

> **There is no `admins.toggle` permission key.** #9 is gated by `admins.update`
> (`AdminController.php:38`). Never invent a key.

> **#9 must never back the deactivate button** — it is not idempotent and a double-click would
> reactivate (backend BUG-002). It is a separate labelled switch only.

---

## 1. `GET /admins`

**Query**: `page`, `per_page` (default 10), plus exactly the four filters declared by `AdminsFilter`
and whitelisted by `AdminController::indexFilters` (`:65-68`):

| Param      | Type       | Matches                                                          |
| ---------- | ---------- | ---------------------------------------------------------------- |
| `search`   | string     | `name` \| `username` \| `phone` \| `email` \| `role.name` (LIKE) |
| `isActive` | `0` \| `1` | `where('is_active', …)` — numeric, not `true`/`false`            |
| `roleId`   | number     | `where('role_id', …)`                                            |
| `blocked`  | `0` \| `1` | `where('blocked', …)`                                            |

Casing is mixed and deliberate: `per_page` is snake_case, the filters are camelCase.
**No sort parameter exists** (research R1).

**Response** — `AdminCollection` wrapping `BaseAdminResource`, normalized to
`Paginated<AdministratorListItem>`:

```jsonc
{ "data": {
    "data": [{
      "id": 7, "email": "ops@platform.com", "username": "ops_lead",
      "phone": "+201234567890", "name": "Operations Lead",
      "is_active": 1, "blocked": 0, "image_url": "https://…/admins/7.png",
      "created_at": "2026-08-01T09:12:44+00:00", "updated_at": "…",
      "role": { "id": 3, "name": "Operations", "description": null,
                "permission_type": 2, "permissions": [ … ], "admins_count": null }
    }],
    "pagination": { "total": 12, "per_page": 10, "current_page": 1,
                    "last_page": 2, "from": 1, "to": 10 }
} }
```

> **`last_login_at` is NOT in the list response.** `BaseAdminResource` omits `birth_date`,
> `login_attempts`, `last_failed_login_at`, and `last_login_at`. The list column set must not
> include last sign-in; it lives on the detail screen. See `plan.md` deviation D-1.

> Nested `role` is a full `BaseRoleResource`, so the row already knows the role's permissions —
> no extra request per row.

---

## 2. `GET /admins/list-dropdown`

`Paginated<DropdownOption>` with `{ id, name, image_url }`. Not required by this feature's screens;
implemented for blueprint completeness.

---

## 3. `GET /admins/{id}`

**Response** — `AdminResource` = the full `Administrator` model: adds `birth_date`,
`login_attempts`, `last_failed_login_at`, `last_login_at`, and optional `created_by`/`updated_by`
(only when eager-loaded; `showWith()` returns `['role']`, so the audit actors are absent in practice).

**Errors**: `404` → not-found state, never a logout.

---

## 4. `POST /admins`

**Body** — JSON when no avatar was chosen; `multipart/form-data` when one was:

```jsonc
{
  "name": "Operations Lead",
  "username": "ops_lead", // OMIT the key entirely to let the server generate it
  "email": "ops@platform.com",
  "phone": "+201234567890", // ^\+\d{10,15}$
  "birth_date": "1990-04-02", // optional, must be before today
  "is_active": 1, // required 0|1
  "blocked": 0, // required 0|1
  "role_id": 3,
  "password": "Str0ng!Pass",
  "password_confirmation": "Str0ng!Pass",
}
```

`image` is appended to `FormData` only when a file was chosen. Field name is exactly `image`
(`AdminRepository::fileFields()` → `['image' => 'image']`).

**Success**: `201`, message-only, no `data`.

---

## 5. `PUT /admins/{id}` — and the multipart exception

**Without an image** — `PUT /admins/{id}`, JSON body. Same fields as create, except:

- **`username` MUST NOT be sent.** `UpdateAdminRequest` has no `username` rule, so it is dropped by
  `validated()` and would never apply. The edit form does not render the field.
- `password` / `password_confirmation` are **optional**; omit both to leave the password unchanged.
- `email` and `phone` uniqueness ignore the current record (`unique:admins,email,{id}`).

**With an image** — `POST /admins/{id}` with `multipart/form-data` and `_method=PUT` appended to the
`FormData`.

Rationale (research R2, confirmed by user): PHP does not populate `$_FILES` for a `PUT` body, so
`request()->hasFile('image')` would be false and the avatar would be **silently dropped** while every
other field saved. Laravel's `_method` spoofing routes the `POST` to the `PUT` action with multipart
parsing intact.

```
POST /api/admin/v1/admins/7
Content-Type: multipart/form-data

_method=PUT
name=Operations Lead
email=ops@platform.com
phone=+201234567890
is_active=1
blocked=0
role_id=3
image=<binary>
```

> Multipart casts every value to a string; `in:1,0` and `exists:roles,id` both accept the string
> forms, so `is_active=1` and `role_id=3` validate correctly.

**Success**: `200`, message-only.

**Errors** (create and update):

| Status | Cause                           | Handling                                                                                                                                                               |
| ------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `422`  | validation                      | Map to fields: `name`, `username`, `email`, `phone`, `birth_date`, `is_active`, `blocked`, `role_id`, `password`, `image`. Unique email/phone land on their own field. |
| `403`  | `AdminPrivilegeDeniedException` | Inline server message; stay on the form; **stay signed in**                                                                                                            |
| `404`  | unknown id                      | Not-found state                                                                                                                                                        |

**403 messages that can occur here** (`AdminPrivilegePolicy`):
`cannot-assign-privileged-role`, `cannot-assign-role-beyond-grant`, `cannot-mutate-privileged-admin`,
`cannot-mutate-more-privileged-admin`, `cannot-change-own-security-fields` (actor changed their own
`role_id`/`is_active`/`blocked`), `cannot-disable-last-privileged-admin`.

---

## 6. `DELETE /admins/{id}`

Behind a confirm dialog. `403` `cannot-delete-self` when deleting your own account;
`cannot-disable-last-privileged-admin` for the last fully-privileged admin. `404` unknown id.

---

## 7/8/9. Status actions

All three are `POST` with **no request body** and return `200` message-only.

| Action          | Idempotent             | Permission          | Notes                         |
| --------------- | ---------------------- | ------------------- | ----------------------------- |
| `deactivate`    | yes → `is_active = 0`  | `admins.deactivate` | Repeat = 200 no-op            |
| `reactivate`    | yes → `is_active = 1`  | `admins.reactivate` | Repeat = 200 no-op            |
| `toggle-status` | **no** — flips `1 ⇄ 0` | `admins.update`     | Separate labelled switch only |

The server distinguishes "changed" from "already in that state" **only by message text**, which
`ApiClient.unwrap` discards. After success, refetch the record (or reload the list) and show the
resulting state — see research R9. Do not parse message strings.

`403` cases: `cannot-change-own-status` (acting on yourself),
`cannot-disable-last-privileged-admin`, `cannot-mutate-more-privileged-admin`.

---

## 10–12. Async export

### `POST /admins/export` → `202`

Filters come from the current list query (`exportFilters()` → `$request->all()`), so the export
mirrors what the operator is looking at.

```jsonc
{
  "success": true,
  "statusCode": 202,
  "data": { "job_id": "9f1c…-uuid", "status": "QUEUED", "estimated_count": 12 },
}
```

> **`status` is the enum NAME string**, not the int backing (`$job->status->name`). Wire values:
> `"QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED" | "EXPIRED"`. The generated
> `AdminExportJobStatus` enum is int-backed and **cannot** parse these — use the string union
> (contract C4, research R12).

**`400` when nothing matches the filters** (`no_admins_found`) — an error envelope, not a job. Show
the message; do not start polling.

### `GET /admins/export/{job}/status` → `200`

```jsonc
{ "data": { "job_id": "9f1c…", "status": "PROCESSING", "requested_at": "…", "completed_at": null } }
```

`COMPLETED` adds `expires_at` and `row_count`. `FAILED` adds `error`.

> **Expiry arrives two ways.** A `COMPLETED` job past `expires_at` returns `success: false` with the
> `job_expired` message — an **error response**, not `status: "EXPIRED"`. Handle both as expired.

Another admin's job returns a not-found message (`findOwnedExportJob` scopes by requester).

**Polling**: every 3 s, stop on `COMPLETED`/`FAILED`/`EXPIRED`, cap at 40 polls (~2 min), tear down
on destroy (Constitution IV).

### `GET /admins/export/{job}/download`

Streams the workbook (`admins_export_{job_id}.xlsx`) — request as a **blob**, not through the JSON
envelope. Errors return `404` with a message for missing, unowned, unfinished, or expired jobs.
`EXPIRED` offers **re-run**, never a dead link.

---

## 13–15. Import

`POST /admins/import` and `POST /admins/import/validate` both take `multipart/form-data`:

| Field        | Rule                                             | Client check before upload       |
| ------------ | ------------------------------------------------ | -------------------------------- |
| `file`       | required, `mimes:xlsx,xls,csv`, `max:10240` (KB) | extension + `10240 * 1024` bytes |
| `chunk_size` | nullable, integer, 10–1000 (default 500)         | range-validated                  |
| `override`   | nullable, `true\|false\|1\|0` (default true)     | sent as `1`/`0`                  |

**`POST /admins/import` is fire-and-forget.** It returns `{ job_id, file_name, file_size }` but there
is **no import status route** — the route list has `import.validate.status` only, and
`AdminService::import` dispatches `ImportAdminsJob` without creating a pollable job row. Confirm
dispatch, tell the operator it is processing in the background, do **not** poll.

**`POST /admins/import/validate` is pollable** via `GET /admins/import/validate/{job}/status`, same
mechanics as the export. On `COMPLETED` the payload carries `preview` (the job's `stats_snapshot`)
instead of `row_count`. The preview's exact keys are not pinned — render defensively (OPEN-3).

---

## Service test assertions (Constitution II)

```ts
list(q)              → GET    'admins'  params page, per_page, search, isActive, roleId, blocked
listDropdown()       → GET    'admins/list-dropdown'
show(7)              → GET    'admins/7'
create(json)         → POST   'admins'
create(withImage)    → POST   'admins'          body instanceof FormData, has 'image'
update(7, json)      → PUT    'admins/7'        ← verb correction; body has NO 'username'
update(7, withImage) → POST   'admins/7'        body instanceof FormData, _method === 'PUT'
destroy(7)           → DELETE 'admins/7'
deactivate(7)        → POST   'admins/7/deactivate'
reactivate(7)        → POST   'admins/7/reactivate'
toggleStatus(7)      → POST   'admins/7/toggle-status'
startExport(f)       → POST   'admins/export'
exportStatus(j)      → GET    `admins/export/${j}/status`
downloadExport(j)    → GET    `admins/export/${j}/download`   responseType 'blob'
startImport(p)       → POST   'admins/import'                 FormData
startImportValidation→ POST   'admins/import/validate'        FormData
importValidationStatus→GET    `admins/import/validate/${j}/status`
```

Also assert: `isActive` serializes as `1`/`0` and never `true`/`false`; an empty filter is omitted
from the query string; an update payload never contains `username`; the export status parser accepts
`"COMPLETED"` and rejects `3`.
