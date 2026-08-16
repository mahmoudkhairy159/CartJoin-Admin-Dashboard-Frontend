# Spec-kit prompt — Administration: Roles & Admins CRUD

Use this file as the feature description for Spec Kit. Do **not** start coding until the spec-kit pipeline has produced `spec.md`, `plan.md`, and `tasks.md` for this feature. Follow the same quality bar as `specs/001-admin-auth/`.

Suggested short name: `administration-roles-admins`.

## Spec-kit pipeline (run in this order)

1. `/speckit-specify` — paste **Feature description** below as the argument.
2. `/speckit-clarify` — only if the spec still has material gaps. Prefer informed defaults from this prompt; do not invent backend behavior.
3. `/speckit-plan` — technical design against the constitution, master plan, and verified Admin module routes.
4. `/speckit-tasks` — dependency-ordered implementation tasks. Shared CRUD building blocks come before feature screens.
5. `/speckit-analyze` — cross-check spec / plan / tasks / constitution. Fix drift before coding.
6. `/speckit-implement` — execute `tasks.md`. Mark tasks `[X]` as they land.

Do not skip to implement. Do not create extra docs beyond `documentation/features/admins.md` and `documentation/features/roles.md` (plan §13). Do not edit `Laravel-Multitenancy-Ecommerce-Single-DB/` or `tagus-angular-material-design-admin-dashboard-template/` — both are git-ignored read-only references.

---

## Feature description

Implement the first Phase 4 identity slice of the Platform Admin dashboard: an **Administration** sidebar group containing **Roles** and **Admins** CRUDs, wired to the live `admin-api` endpoints in the Laravel Admin module. This feature is the **reference CRUD blueprint** every later list/form feature clones.

A signed-in platform administrator with the matching permission keys must be able to:

- Open **Administration** in the sidebar and navigate to Roles and Admins.
- List, search/filter, view, create, edit, and delete **roles**, including a permission matrix over the generated 223 `PermissionKey` values.
- List, search/filter, view, create, edit, delete, deactivate, reactivate, and toggle **platform administrators**, assign a role, upload an avatar, and run **async** export / import / import-validate jobs.

Reuse the auth/profile foundation already shipped (`specs/001-admin-auth`): session, permission directive/guard, 422 mapping, confirm dialogs, avatar field, password validators, Tagus shell, i18n `en`/`ar`, light/dark/RTL.

### Why this exists

Platform operators cannot manage the rest of the marketplace until they can manage who else may operate it. Roles define the grant; admins are the actors. The master plan (`documentation/frontend-implementation-plan.md` §11 Phase 4 and §16) names the Admins screen as the clone-able CRUD reference.

---

## Scope

### In scope

1. **Sidebar — Administration group**
   - Add a permission-filtered `NavItem` group in `src/app/layout/navigation/nav.config.ts`.
   - Label: Administration (`nav.administration`).
   - Children:
     - Roles → `/roles` (`roles.show`)
     - Admins → `/admins` (`admins.show`)
   - Hide the group when the actor has neither child permission. Match existing sidebar group markup (Tagus nested section already in `sidebar.component.ts`).
   - Do **not** add Users, Configs, Tags, Geo, or other Platform items in this feature.

2. **Roles feature** (`src/app/features/roles/`)
   - List, create, edit, detail, delete.
   - Permission catalog from `GET /permissions`.
   - Role dropdown/list helpers for the Admins form.

3. **Admins feature** (`src/app/features/admins/`)
   - List, create, edit, detail, delete.
   - Deactivate / reactivate (idempotent) and toggle-status.
   - Async export, import, and import-validate with job polling and download.
   - Role assignment via `GET /roles/list-dropdown`.

4. **Shared CRUD building blocks that this blueprint needs and that do not exist yet**
   Build them as first-party Tagus ports (signals, server-side paging), not one-off feature markup:
   - `core/api/export-job.service.ts` — async job poll + download; status is the **enum name string** (`QUEUED` / `PROCESSING` / `COMPLETED` / `FAILED` / `EXPIRED`).
   - `shared/components/data-table` — MatTable + paginator, **server-side** from `Paginated<T>`. Tagus `tables/data-table` is visual only; do not copy its client-side `MatTableDataSource`.
   - `shared/components/filter-bar` — search + filters bound to URL query params.
   - `shared/components/translatable-input` — `{locale}.name` / `{locale}.description` for `en` and `ar`.
   - `shared/components/permission-matrix` — grouped checkboxes over generated keys; no Tagus equivalent — compose from Tagus `ui-kit/checkbox` + expansion panels.
   - `shared/components/export-button` and `import-dialog` — **async mode** for admins.
   - `shared/components/entity-select` — `/list-dropdown` autocomplete.
   - Extend `CrudApiService` as needed so **verbs match the route file** (Roles/Admins `update` is `PUT`, not POST). Multipart admin create/update may use `FormData`; if Laravel cannot parse files on PUT, use POST + `_method=PUT` and document it. Do not silently POST JSON updates.

5. **Routes, i18n, tests, feature docs**
   - Lazy routes under the authenticated dashboard layout.
   - `en.json` / `ar.json` for every user-visible string.
   - Unit tests for both API services (paths and verbs vs the route file).
   - Component tests for list + form screens (loading, empty, error, permission-gated actions, 422 mapping).
   - `documentation/features/roles.md` and `documentation/features/admins.md`.

### Out of scope

- Tenant Admins, Tenant Roles, Vendor Admins, Vendor Roles, Users.
- Other Platform nav items (Configs, Tags, Colors, Currencies, Geo, Feature Flags, Settings).
- Backend or Tagus source edits.
- Sending `X-Tenant-ID`. Admins and Roles are platform-scoped; there is no `tenant_id` on these payloads.
- Impersonation (no routes exist).
- Closing or editing *the signed-in admin's own profile* here — that remains `/profile`.

---

## Sources of truth (read before specifying or coding)

| Need | Path |
|---|---|
| Master plan (Phase 4, DoD, C1–C4, folder shape) | `documentation/frontend-implementation-plan.md` |
| Constitution | `.specify/memory/constitution.md` |
| Prior feature pattern | `specs/001-admin-auth/` and `documentation/features/auth.md` |
| **Ground truth routes** | `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Admin/routes/admin-api.php` |
| Controllers / status codes | `.../Modules/Admin/App/Http/Controllers/{Admin,Role,Permissions}Controller.php` |
| Resources (response fields) | `.../Modules/Admin/App/resources/{Admin,Role}/*` |
| Validation / 422 keys | `.../Modules/Admin/App/Http/Requests/{Admin,Role}/*` |
| Filters | `.../Modules/Admin/App/Filters/{Admins,Roles}Filter.php` |
| ACL keys | `.../Modules/Admin/config/acl.php` |
| Privilege / delete rules | `.../Modules/Admin/App/Services/{Admin,Role}Service.php`, `AdminPrivilegePolicy.php` |
| Module doc (business rules; verify vs source) | `Laravel-Multitenancy-Ecommerce-Single-DB/documentation/modules/admin.md` |
| Postman grouping | `Laravel-Multitenancy-Ecommerce-Single-DB/documentation/postman/Admin APIs.postman_collection.json` folders **Permissions & Roles** and **Admins** |
| Frontend plan feature docs | `documentation/` (this app) |
| Design | `tagus-angular-material-design-admin-dashboard-template/tagus/src/` |

**Never invent an endpoint, field, status, or permission key.** If it is not in the Admin route file or the Admin Postman collection, it does not exist — record an open question instead.

Backend prose docs are wrong on C1–C4. For this feature specifically:

- **C1** — paginated lists are `data.data[]` + `data.pagination{...}`, not `items`.
- **C2** — `permission_type` is **int on read** (`RolePermissionType.ALL = 1`, `CUSTOM = 2`) and **string on write** (`'all' | 'custom'`).
- **C4** — Admins export/import is the **async job** pattern (`202` + `job_id` + poll + download). Roles have **no** export.

---

## Verified API contract

Base: `/api/admin/v1`. Guard: `admin-api` JWT. Envelope as already handled by `ApiClient`.

### Permissions

| Method | Path | Permission middleware | Notes |
|---|---|---|---|
| `GET` | `/permissions` | auth only | Catalog of available ACL groups/keys for the role editor. **Not** the signed-in actor's grants (those live on `admin.role`). |

### Roles — `Modules/Admin/routes/admin-api.php`

| Method | Path | Permission | Notes |
|---|---|---|---|
| `GET` | `/roles` | `roles.show` | Paginated. Filter: `search` (translation name). |
| `GET` | `/roles/list-dropdown` | auth (not in `only[]`) | Dropdown options for admin forms. |
| `GET` | `/roles/list` | auth (not in `only[]`) | Unpaginated list. |
| `GET` | `/roles/{id}` | `roles.show` | Includes `translations`, `admins_count`. |
| `POST` | `/roles` | `roles.create` | `201` message-only success. |
| `PUT` | `/roles/{id}` | `roles.update` | `200` message-only success. |
| `DELETE` | `/roles/{id}` | `roles.destroy` | `200` message-only. |

**Role write payload** (Store/Update):

```jsonc
{
  "en": { "name": "string, required, max 255, unique per locale", "description": "nullable, min 6, max 5000" },
  "ar": { "name": "…", "description": "…" },
  "permission_type": "all" | "custom",   // STRING on write
  "permissions": ["admins.show", "…"]    // required_if permission_type=custom; must be valid ACL keys
}
```

**Role read shape** (`RoleResource` / `BaseRoleResource`): `id`, `name`, `description`, `permission_type` (**int 1\|2**), `permissions` (`PermissionKey[] | null`), `admins_count`, plus on show: `translations`, optional `created_by` / `updated_by`.

**Role error UX (do not log out):**

- `403` `AdminPrivilegeDeniedException` — actor cannot grant that permission set.
- `400` cannot delete super-admin role (`Role::SUPER_ADMIN_ID = 1`).
- `400` `RoleInUseException` — role still has administrators; message includes assignment count.
- `404` unknown id — not-found state.
- `422` field errors mapped onto the form (`en.name`, `ar.name`, `permissions`, …).

### Admins

| Method | Path | Permission | Notes |
|---|---|---|---|
| `GET` | `/admins` | `admins.show` | Filters: `search`, `isActive`, `roleId`, `blocked`. |
| `GET` | `/admins/list-dropdown` | auth (not in `only[]`) | |
| `GET` | `/admins/{id}` | `admins.show` | |
| `POST` | `/admins` | `admins.create` | Multipart when `image` is sent. `201` message-only. |
| `PUT` | `/admins/{id}` | `admins.update` | Multipart when `image` is sent. `200` message-only. |
| `DELETE` | `/admins/{id}` | `admins.destroy` | Cannot delete self → `403`. |
| `POST` | `/admins/{id}/deactivate` | `admins.deactivate` | Idempotent → `is_active = 0`. Distinct already-deactivated message. |
| `POST` | `/admins/{id}/reactivate` | `admins.reactivate` | Idempotent → `is_active = 1`. |
| `POST` | `/admins/{id}/toggle-status` | `admins.update` | **Not** idempotent. No `admins.toggle` key exists. |
| `POST` | `/admins/export` | `admins.export` | `202` + `job_id`. |
| `GET` | `/admins/export/{job}/status` | `admins.export` | Status = **name string**. |
| `GET` | `/admins/export/{job}/download` | `admins.export` | Stream. `EXPIRED` → re-run, not a dead link. |
| `POST` | `/admins/import` | `admins.import` | Multipart `file` (`xlsx,xls,csv`, max 10240 KB), optional `chunk_size` 10–1000, `override`. |
| `POST` | `/admins/import/validate` | `admins.import` | Dry-run preview job. |
| `GET` | `/admins/import/validate/{job}/status` | `admins.import` | |

**Admin write payload** (`StoreAdminRequest` / `UpdateAdminRequest`):

| Field | Create | Update |
|---|---|---|
| `name` | required, string, min 6, max 256 | same |
| `username` | nullable, min 6, max 256, unique; **omit to let the server generate** | **not in Update request** — do not send |
| `email` | required, email, unique | required, unique except self |
| `phone` | required, E.164 `^\+\d{10,15}$`, unique | same |
| `birth_date` | nullable, date, before today | same |
| `is_active` | required `0\|1` | required `0\|1` |
| `blocked` | required `0\|1` | required `0\|1` |
| `role_id` | required, exists `roles,id` | same |
| `password` / `password_confirmation` | required, `AdminPasswordRules` | optional; same policy when present |
| `image` | nullable image jpeg/png/jpg/svg, max **5000 KB** | same |

Reuse `shared/validators/admin-auth.validators.ts` for name/phone/password/avatar. Laravel `max:` on files is kilobytes: `5000 * 1024` bytes, not 5 MiB.

**Admin read shape** (`Administrator` already in `src/app/domain/models/admin.model.ts`): `id`, `email`, `username`, `phone`, `birth_date`, `name`, `is_active`, `blocked`, `login_attempts`, `last_failed_login_at`, `last_login_at`, `image_url`, timestamps, nested `role`, optional `created_by` / `updated_by`.

**Admin privilege UX (`AdminPrivilegeDeniedException` → 403, toast, stay signed in):**

- Cannot assign a fully privileged (`permission_type = ALL`) role unless the actor is allowed to.
- Cannot mutate a fully privileged admin, or one with a higher grant than the actor.
- Cannot disable/delete the last active fully privileged admin.
- Cannot delete self (`cannot-delete-self`).

Frontend gating is UX only. Still hide/disable actions with `*appHasPermission` using **generated** keys from `@core/authorization/permission-keys`. Never hand-write key strings. Never parse keys.

Generated keys for this feature:

`roles.show` `roles.create` `roles.update` `roles.destroy`  
`admins.show` `admins.create` `admins.update` `admins.destroy` `admins.deactivate` `admins.reactivate` `admins.export` `admins.import`

There is **no** `admins.toggle` key — toggle-status uses `admins.update`.

---

## Screens and Tagus mapping

Port structure, spacing, cards, tables, forms, menus, and badges from Tagus. Rewrite behavior with signals and server-side data. Never commit template source or demo photography.

| Screen | Route | Tagus reference | Behavior |
|---|---|---|---|
| Roles list | `/roles` | `pages/ecommerce-page/products-customers` (list card + avatar/title row) **and** `tables/data-table` (MatTable chrome, `tagus-card`, header + overflow menu) | Server-side page/sort/filter. Columns: name, permission type chip, admins count, actions. Filter: `search` in URL. |
| Role create | `/roles/new` | `forms/basic-form` + `ui-kit/dialog` patterns | Translatable name/description; permission type; matrix when Custom. Unsaved-changes guard. |
| Role edit | `/roles/:id/edit` | same | Prefill from show. Super-admin role: follow backend (update may 403 / delete is 400) — disable delete in UI for id `1`. |
| Role detail | `/roles/:id` | Tagus account/profile card + description | Read-only summary + permission chips/matrix. |
| Admins list | `/admins` | `products-customers` (user-info cell: avatar, name, username) + `data-table` | Columns: admin (avatar+name+username), email, phone, role, active chip, blocked chip, last login, actions menu. Filters in URL: `search`, `isActive`, `roleId`, `blocked`. |
| Admin create | `/admins/new` | `forms/basic-form`, `projects/p-users/create-user-dialog.html`, existing `avatar-field` | Multipart when image chosen. Role entity-select from `/roles/list-dropdown`. |
| Admin edit | `/admins/:id/edit` | same | Password optional. Do not send `username`. |
| Admin detail | `/admins/:id` | Tagus `pages/profile` / account header | Status, role, audit, last login. Actions: edit, deactivate/reactivate, delete (confirm). |
| Confirm destroy / deactivate | dialogs | existing `confirm-dialog` / `type-to-confirm-dialog` | Destroy and deactivate behind confirm. |
| Export / import | list toolbar | Tagus card header actions + `ui-kit/dialog` | Async job UI: poll, progress, download, `EXPIRED` → re-run, `FAILED` → error, `429` → cooldown. |

Permission matrix: no Tagus page. Group keys by ACL resource (the `GET /permissions` payload groups). Checkboxes from `ui-kit/checkbox`. Selecting **All** clears/hides the matrix and sends `permission_type: "all"` with no `permissions` array requirement. Selecting **Custom** requires at least one key.

Lists below `md` use stacked cards (plan §8.6), not horizontal scroll. Empty, loading, error, and 404-not-found states are mandatory. `403` on a page load → forbidden/toast, not logout. `404` on show → not-found, not logout.

---

## Architecture constraints (non-negotiable)

Follow `.specify/memory/constitution.md` and `CLAUDE.md` / `AGENTS.md`.

- Feature API services extend `CrudApiService<T>` and own **all** HTTP. Components never inject `HttpClient`.
- Models live in `src/app/domain/models/` (extend `Administrator` / `Role` as needed; add filter + payload types in the feature folder per plan §2).
- Enums from `@domain/enums` (`RolePermissionType`, `AdminExportJobStatus`, `AdminExportJobType`). Permission keys from `@core/authorization/permission-keys`. Never hand-edit generated files.
- Booleans on the wire are `0 | 1`.
- Money N/A here. Still do not invent numeric money parsing elsewhere.
- Filter state in the **URL query**, not a store.
- Routes: `permission` + `breadcrumb`/`title` data; `permissionGuard`; lazy `loadChildren`.
- Destructive actions: `ConfirmDialog`. Unsaved forms: existing unsaved-changes guard.
- i18n: every string through ngx-translate. Verify light, dark, RTL, mobile, desktop.
- Token/storage only via `core/auth/token.storage.ts`.
- No `any`, no non-null assertions to silence types.
- Reuse `shared/forms/async-form-submit.ts` and `form-errors.ts` for 422 mapping. Create/update successes are often **message-only** (`data` absent) — treat like auth N1; toast `message` and navigate back to the list.
- Export job polling: declare interval and stop condition in the plan; tear down on destroy. Do not poll forever after `COMPLETED` / `FAILED` / `EXPIRED`.
- Folder shape (plan §2):

```
features/roles/
  roles.routes.ts
  services/roles-api.service.ts
  models/role-filters.model.ts, role-payload.model.ts
  pages/role-list/ role-form/ role-detail/
  components/   # permission-matrix may be shared instead

features/admins/
  admins.routes.ts
  services/admins-api.service.ts
  models/admin-filters.model.ts, admin-payload.model.ts
  pages/admin-list/ admin-form/ admin-detail/
```

Service files are named after the **plural** resource (`admins-api.service.ts`, `roles-api.service.ts`) so they cannot be confused with `admin-api` / `tenant-api` guards.

---

## User scenarios the spec MUST cover

P1 — List and open Roles; create a Custom role with a subset of keys; create an All role; edit; refuse delete of super-admin role and of a role still assigned to admins.

P1 — List Admins with search/role/active/blocked filters surviving reload (URL); create an admin with role + password + optional avatar; edit without sending username; 422 unique email/phone mapped to fields.

P1 — Permission-filtered nav and buttons: an actor with only `admins.show` can list but not create.

P2 — Deactivate / reactivate are idempotent and show the backend’s already-deactivated / already-active messages; toggle-status is separate and gated by `admins.update`.

P2 — Privilege denials (403) toast the server message and leave the session intact (cannot delete self, cannot assign ALL role, cannot mutate a more privileged admin, cannot disable last privileged admin).

P2 — Async export: start job, poll status, download when `COMPLETED`, re-run when `EXPIRED`, surface `FAILED`. Import + validate preview with file type/size client checks before upload.

P3 — Detail pages, empty/error/not-found, stacked mobile tables, RTL/dark, accessibility (labels, focus, `aria-current` on nav).

---

## Definition of done (plan §15, applied to this slice)

- [ ] `/roles` and `/admins` registered with `permission` + breadcrumb data and guarded
- [ ] `RolesApiService` / `AdminsApiService` extend `CrudApiService` with paths and verbs verified against `Modules/Admin/routes/admin-api.php`
- [ ] List screens: server-side pagination, sort, filter bar, empty/loading/error
- [ ] Create/edit: reactive forms, 422 mapping, unsaved-changes guard, translatable role fields, multipart admin image
- [ ] Destroy / deactivate behind confirm
- [ ] Every action gated by `*appHasPermission` with generated keys
- [ ] `permission_type` chips from generated `RolePermissionType` (read int, write string)
- [ ] Admins export/import wired as **async** jobs; Roles have no export button
- [ ] Light + dark + RTL, mobile + desktop
- [ ] Unit tests for both services; component tests for both lists and both forms
- [ ] `documentation/features/roles.md` and `documentation/features/admins.md`
- [ ] No `X-Tenant-ID` anywhere
- [ ] Administration sidebar group visible only when at least one child is permitted

---

## Implementation notes for `/speckit-plan` and `/speckit-implement`

- Read the Admin module **before** writing services. Copy field names from Resources/Requests, not from memory.
- `GET /permissions` response shape: read `PermissionService` / resource in the backend — do not assume. Group the matrix by that payload.
- `CrudApiService.update` currently POSTs; this feature must make Role/Admin update match `PUT` (and document multipart).
- Message-only create/update: after success, `show()` if the UI needs the new id, or navigate to list. Do not assume `data.id` is present.
- `list-dropdown` is the correct source for the admin form role picker; do not paginate the full roles index inside the form.
- Status chips: reuse `shared/components/status-chip`.
- Avatar: reuse `shared/components/avatar-field`.
- Tests: assert service URLs/verbs against the route file; assert write payloads use `'all'|'custom'` while read models use `1|2`.
- Do not run `ng serve` / `ng build` unless asked; do run targeted `ng test --filter` for new specs if the environment allows.

When `/speckit-specify` asks for clarifications, resolve from this prompt. Only ask the user if a choice would change product scope (for example: whether toggle-status is exposed in the UI vs deactivate/reactivate only). Default: expose **deactivate** and **reactivate** on the list/detail, and expose **toggle** only if it can be a single labeled switch that calls `/toggle-status` under `admins.update` — do not call toggle from the deactivate button (backend BUG-002).
