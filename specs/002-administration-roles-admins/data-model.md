# Phase 1 Data Model: Administration — Roles & Admins

**Feature**: `specs/002-administration-roles-admins`
**Date**: 2026-08-17

Types below are the frontend's view of the backend contract. Every field is traced to a backend
Resource (read), Form Request (write), or Filter (query). Enums and permission keys are **imported
from generated files** — never redeclared.

Existing models that already match the contract are reused unchanged:
`src/app/domain/models/role.model.ts` (`Role`) and `src/app/domain/models/admin.model.ts`
(`Administrator`).

---

## 1. Read models

### 1.1 `Role` — reused as-is

`src/app/domain/models/role.model.ts`. Matches `BaseRoleResource` (list rows) exactly.

```ts
interface Role {
  id: number;
  name: string; // resolved translation for the request locale
  description: string | null;
  permission_type: RolePermissionType; // int 1|2 on the wire — see research R7
  permissions: PermissionKey[] | null; // null when permission_type === ALL
  admins_count?: number; // present via withCount(['admins'])
}
```

### 1.2 `RoleDetail` — new, extends `Role`

`RoleResource` adds `translations` and optional audit attribution over `BaseRoleResource`.

```ts
interface RoleTranslation {
  id: number;
  role_id: number;
  locale: string; // 'en' | 'ar'
  name: string;
  description: string | null;
}

interface AuditActor {
  id: number;
  name: string;
  email: string;
  image_url: string | null;
}

interface RoleDetail extends Role {
  translations: RoleTranslation[]; // raw model translations, not a Resource
  created_by?: AuditActor | null; // only when the relation was eager-loaded
  updated_by?: AuditActor | null;
}
```

> `translations` is serialized straight from the Eloquent relation (`RoleResource:23`), so it carries
> the raw translation-table columns rather than a shaped Resource. The edit form reads it to prefill
> per-locale fields; `RoleController::showWith()` returns `[]`, so `created_by`/`updated_by` are
> absent in practice and both are optional.

### 1.3 `Administrator` — reused as-is

`src/app/domain/models/admin.model.ts`. Matches `AdminResource` (detail).

**List rows return `BaseAdminResource`, a strict subset**: no `birth_date`, `login_attempts`,
`last_failed_login_at`, or `last_login_at`. Modelled explicitly so the list cannot read a field the
list response does not contain:

```ts
type AdministratorListItem = Pick<
  Administrator,
  | 'id'
  | 'email'
  | 'username'
  | 'phone'
  | 'name'
  | 'is_active'
  | 'blocked'
  | 'image_url'
  | 'created_at'
  | 'updated_at'
  | 'role'
>;
```

> Consequence for FR-021: **"last sign-in" cannot be a list column** — `last_login_at` is not in
> `BaseAdminResource`. It appears on the detail screen only. The list shows `created_at` instead.
> Recorded in `plan.md` as a spec deviation.

### 1.4 Dropdown option

Shared by the role picker (`/roles/list-dropdown`) and, if ever needed, the admin picker.

```ts
interface DropdownOption {
  id: number;
  name: string;
  image_url?: string | null; // AdminDropdownResource only
}
```

Both dropdown endpoints return `{ data: [...], pagination: {...} }`, so they parse as
`Paginated<DropdownOption>` through the existing `ApiClient` normalization.

### 1.5 Permission catalogue

Shape derived from `Core::getACL()` — an **object keyed by resource slug** (research R6).

```ts
interface PermissionCatalogueEntry {
  key: string; // opaque; narrowed to PermissionKey when known
  name: string; // already localized by the backend
}

interface PermissionCatalogueGroup {
  name: string; // already localized
  sort: number;
  permissions: PermissionCatalogueEntry[];
}

type PermissionCatalogue = Record<string, PermissionCatalogueGroup>;

/** View model after sorting by `sort` and preserving the slug. */
interface PermissionGroupView {
  slug: string;
  label: string; // group.name, or slug when absent
  permissions: readonly { key: string; label: string }[];
}
```

`key` stays `string`, not `PermissionKey`: a backend that adds a permission before
`npm run gen:types` is re-run must still render and remain selectable (R6). Keys are never parsed.

### 1.6 Export / import job

```ts
/** Wire values are enum NAME strings, not the int backing — research R12 / contract C4. */
type ExportJobStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';

const TERMINAL_EXPORT_STATUSES = ['COMPLETED', 'FAILED', 'EXPIRED'] as const;

interface ExportJobDispatch {
  // 202 body from POST /admins/export
  job_id: string; // uuid
  status: ExportJobStatus;
  estimated_count: number;
}

interface ExportJobStatusResponse {
  // GET /admins/export/{job}/status
  job_id: string;
  status: ExportJobStatus;
  requested_at: string;
  completed_at: string | null;
  expires_at?: string; // COMPLETED only
  row_count?: number; // COMPLETED + type EXPORT
  preview?: ImportPreviewStats; // COMPLETED + type IMPORT_PREVIEW
  error?: string; // FAILED only
}

interface ImportDispatch {
  // POST /admins/import — fire-and-forget
  job_id: string;
  file_name: string;
  file_size: string; // pre-formatted, e.g. "1.2 MB"
}

interface ImportPreviewDispatch {
  // POST /admins/import/validate
  job_id: string;
  status: ExportJobStatus;
  file_name: string;
  file_size: string;
}
```

`ImportPreviewStats` is the job's `stats_snapshot`. Its exact keys are set by
`AdminsImportPreview`/`GenerateAdminsImportPreviewJob` and are **not pinned here** — the preview is
rendered defensively as labelled key/value rows over whatever the payload contains, so an unexpected
key is displayed rather than dropped. Recorded as OPEN-3 in `plan.md`.

**Client-side job state** (not on the wire):

```ts
type ExportJobPhase = 'idle' | 'starting' | 'polling' | 'ready' | 'failed' | 'expired' | 'timeout';
```

`expired` is reachable two ways: `status === 'EXPIRED'`, or a `success: false` envelope carrying the
`job_expired` message (research R12).

---

## 2. Write payloads

### 2.1 Role write — `RolePayload`

From `StoreRoleRequest` / `UpdateRoleRequest` (identical rule sets apart from unique-ignore).

```ts
interface RoleTranslationPayload {
  name: string; // required, max 255, unique per locale
  description?: string | null; // nullable; when present min 6, max 5000
}

interface RolePayload {
  en: RoleTranslationPayload;
  ar: RoleTranslationPayload;
  permission_type: 'all' | 'custom'; // STRING on write — C2 / research R7
  permissions?: string[]; // required_if custom; OMITTED entirely when 'all'
}
```

**Validation rules mirrored on the form** (backend rule → frontend validator):

| Field                  | Backend rule                                                           | Frontend                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `{locale}.name`        | `required, string, max:255, unique(role_translations,name) per locale` | required + maxLength 255; uniqueness is server-only → 422 on `en.name` / `ar.name`                       |
| `{locale}.description` | `nullable, string, max:5000, min:6`                                    | conditional: valid when empty; when non-empty min 6 / max 5000. Blank normalized to `null` before submit |
| `permission_type`      | `required, in:all,custom`                                              | required radio/toggle; mapped from `RolePermissionType` int on submit                                    |
| `permissions`          | `array, required_if:permission_type,custom, ValidPermissionKeysRule`   | required (≥1) only when Custom; omitted when All                                                         |
| `permissions.*`        | `string, distinct`                                                     | Set-backed selection guarantees distinctness                                                             |

### 2.2 Admin write — `AdminCreatePayload` / `AdminUpdatePayload`

```ts
interface AdminCreatePayload {
  name: string; // required, 6..256
  username?: string; // OPTIONAL, 6..256, unique — omit entirely to auto-generate
  email: string; // required, email, unique
  phone: string; // required, /^\+\d{10,15}$/, unique
  birth_date?: string | null; // nullable, date, before today (YYYY-MM-DD)
  is_active: 0 | 1; // required, in:1,0
  blocked: 0 | 1; // required, in:1,0
  role_id: number; // required, exists:roles,id
  password: string; // required, policy below
  password_confirmation: string;
  image?: File; // nullable image jpeg/png/jpg/svg, max 5000 KB
}

/** `username` is ABSENT from UpdateAdminRequest — sending it is meaningless; never send it. */
type AdminUpdatePayload = Omit<
  AdminCreatePayload,
  'username' | 'password' | 'password_confirmation'
> & {
  password?: string; // optional; same policy when present
  password_confirmation?: string;
};
```

**Validation rules mirrored on the form**:

| Field                   | Backend rule                                                               | Frontend validator (reused)                                          |
| ----------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `name`                  | `required, string, min:6, max:256`                                         | `adminNameValidators()`                                              |
| `username`              | create only: `nullable, min:6, max:256, unique`                            | `adminUsernameValidators()`; control omitted from payload when blank |
| `email`                 | `required, email, unique` (update: except self)                            | `adminEmailValidators()`; uniqueness → 422                           |
| `phone`                 | `required, regex:/^\+\d{10,15}$/, unique`                                  | `adminPhoneValidators()` (existing `e164` validator)                 |
| `birth_date`            | `nullable, date, before:today`                                             | `optionalAdminBirthDateValidators()`                                 |
| `is_active` / `blocked` | `required, in:1,0`                                                         | required; emitted as numeric `0`/`1`                                 |
| `role_id`               | `required, exists:roles,id`                                                | required; from `/roles/list-dropdown`                                |
| `password`              | create `required`, update `nullable`; `min:8, max:256`, regex, `confirmed` | `adminPasswordValidators('password_confirmation')`                   |
| `image`                 | `nullable, image, mimes:jpeg,png,jpg,svg, max:5000` (KB)                   | `validateAdminAvatar()` — `ADMIN_AVATAR_MAX_BYTES = 5000 * 1024`     |

Password policy regex (`AdminPasswordRules::REGEX`): at least one lowercase, one uppercase, one
digit, one non-word character. Already encoded in `passwordPolicyValidator`.

### 2.3 Import payload

```ts
interface ImportAdminsPayload {
  file: File; // required, mimes:xlsx,xls,csv, max 10240 KB
  chunk_size?: number; // nullable, integer, 10..1000 (server default 500)
  override?: 0 | 1; // nullable, in: true|false|1|0 (server default true)
}

const ADMIN_IMPORT_MAX_BYTES = 10240 * 1024;
const ADMIN_IMPORT_EXTENSIONS = ['xlsx', 'xls', 'csv'] as const;
```

Always sent as `FormData`.

---

## 3. Query models

```ts
interface PageQuery {
  page?: number; // Laravel paginator, 1-based
  per_page?: number; // snake_case — BaseController default 10
}

/** RolesFilter declares `search` only (matches translated name). */
interface RoleListQuery extends PageQuery {
  search?: string;
}

/** AdminsFilter declares exactly these four. */
interface AdminListQuery extends PageQuery {
  search?: string; // name | username | phone | email | role.name
  isActive?: 0 | 1; // camelCase; numeric
  roleId?: number;
  blocked?: 0 | 1;
}
```

No sort fields: the endpoints accept none (research R1). `toQueryParams` drops `undefined`/`''`, so
a cleared filter is omitted rather than sent empty.

**URL ↔ query mapping**: query-string keys are identical to the API keys, so a shared
`readListQuery(paramMap)` parses and validates once. Values are coerced (`Number`, `0|1`) and invalid
values discarded rather than forwarded.

---

## 4. Entity relationships

```
Role 1 ──── * Administrator          (admins.role_id, restrictOnDelete)
Role 1 ──── * RoleTranslation        (en, ar)
Role * ──── * Permission             (via Role.permissions: PermissionKey[]; null when type = ALL)
Administrator 1 ──── * ExportJob     (requester scoping; jobs are private to their requester)
```

**Invariants enforced server-side, surfaced client-side:**

- A `Role` with `admins_count > 0` cannot be deleted → 400 with the count (research R11).
- `Role.id === 1` (super admin) cannot be deleted → 400. Delete control hidden for id 1.
- `permission_type === ALL` ⇒ `permissions` is `null`; the UI states "grants everything".
- An `Administrator` always has exactly one `Role` (`role_id` required on create and update).
- The last active, unblocked, fully-privileged `Administrator` cannot be deactivated, blocked,
  demoted, or deleted → 403.
- An actor cannot change their own `role_id`, `is_active`, or `blocked` → 403
  (`cannot-change-own-security-fields`), nor delete themselves → 403 (`cannot-delete-self`).

---

## 5. State transitions

### Administrator active state

```
          deactivate (idempotent, admins.deactivate)
  active ─────────────────────────────────────────► inactive
         ◄─────────────────────────────────────────
          reactivate (idempotent, admins.reactivate)

  active ◄──── toggle-status (NOT idempotent, admins.update) ────► inactive
```

- `deactivate` on an already-inactive admin: 200, no state change, distinct server message.
- `reactivate` on an already-active admin: 200, no state change, distinct server message.
- Neither message is observable to the client (research R8/R9) — the UI refetches and shows the
  resulting state.
- `toggle-status` is never used to implement the deactivate button (backend BUG-002).

### Export job

```
QUEUED ──► PROCESSING ──► COMPLETED ──► (expires) ──► EXPIRED
                      └─► FAILED
```

`COMPLETED`, `FAILED`, `EXPIRED` are terminal → polling stops. `EXPIRED` offers re-run, not download.
An expired `COMPLETED` job may surface as a `success: false` error envelope instead of a status
string; both map to the same client phase.

---

## 6. Feature file placement

```
src/app/domain/models/
  role.model.ts                    # exists — add RoleDetail, RoleTranslation, AuditActor
  admin.model.ts                   # exists — add AdministratorListItem
  dropdown-option.model.ts         # new
  permission-catalogue.model.ts    # new
  export-job.model.ts              # new

src/app/features/roles/
  roles.routes.ts
  services/roles-api.service.ts
  models/role-filters.model.ts     # RoleListQuery
  models/role-payload.model.ts     # RolePayload, RoleTranslationPayload
  pages/role-list/ role-form/ role-detail/

src/app/features/admins/
  admins.routes.ts
  services/admins-api.service.ts
  services/permissions-api.service.ts   # GET /permissions (shared with roles)
  models/admin-filters.model.ts    # AdminListQuery
  models/admin-payload.model.ts    # AdminCreatePayload, AdminUpdatePayload, ImportAdminsPayload
  pages/admin-list/ admin-form/ admin-detail/
```

Services are named for the **plural resource** (`admins-api.service.ts`) so they cannot be confused
with the `admin-api` guard.
