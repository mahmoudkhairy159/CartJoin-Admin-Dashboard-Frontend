# Phase 1 Data Model: Tenancy — Tenants

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Date**: 2026-08-21

Field shapes are taken from `BaseTenantResource`, `TenantResource`, `StoreTenantRequest`, `UpdateTenantRequest`
and `TenantFilter`. Validation rules mirror the form requests exactly.

---

## `TenantListItem` — one row of `GET /tenants`

Emitted by `BaseTenantResource`, constrained by `indexSelected()`.

| Field            | Type             | Notes                                                                       |
| ---------------- | ---------------- | --------------------------------------------------------------------------- |
| `id`             | `number`         |                                                                             |
| `code`           | `string \| null` | Nullable and unique; fixed at creation                                      |
| `type`           | `TenantTypeEnum` | Int 1–6, generated enum                                                     |
| `is_active`      | `0 \| 1`         | Tinyint                                                                     |
| `image_url`      | `string \| null` | Accessor over the selected `image` column                                   |
| `name`           | `string`         | Current locale's translation                                                |
| `slug`           | `string`         | Current locale's translation; server-generated                              |
| `created_at`     | `string`         | ISO timestamp                                                               |
| `users_count`    | `number`         | From `indexWithCount(['users'])`                                            |
| ~~`email`~~      | —                | **Always `null`** — column not selected (**R-001**). Do not model as usable |
| ~~`phone`~~      | —                | **Always `null`** — same                                                    |
| ~~`updated_at`~~ | —                | **Always `null`** — same                                                    |

The three struck fields are present in the JSON but never populated. Type them as `null` rather than
`string | null` so a component cannot read them by accident, or omit them from `TenantListItem` entirely — the
latter is preferred and is what the contract test asserts.

## `Tenant` — `GET /tenants/{id}`

Emitted by `TenantResource`. `showSelected()` is empty, so the whole row loads.

Everything in `TenantListItem` **actually populated**, plus:

| Field          | Type                  | Notes                                                                                                 |
| -------------- | --------------------- | ----------------------------------------------------------------------------------------------------- |
| `email`        | `string \| null`      | Populated here                                                                                        |
| `phone`        | `string`              | Populated here; E.164-ish                                                                             |
| `updated_at`   | `string`              | Populated here                                                                                        |
| `translations` | `TenantTranslation[]` | **Always present** — not behind `whenLoaded` (**R-002**). Source for the edit form's per-locale names |

**Never present**, despite being declared on the resource — `showWith()` returns `[]`, so every `whenLoaded()`
branch is absent: `working_hours`, `working_days`, `day_off`, `owners`, `tenant_admins`, `created_by`, `updated_by`.
Do not model these as optional; model them as absent. FR-018 and FR-036 forbid rendering them.

## `TenantTranslation`

| Field    | Type           |
| -------- | -------------- |
| `locale` | `'en' \| 'ar'` |
| `name`   | `string`       |
| `slug`   | `string`       |

## `TenantCreatePayload`

| Field           | Required        | Rule                                                                   |
| --------------- | --------------- | ---------------------------------------------------------------------- |
| `{locale}.name` | Yes, per locale | `required, string, max:255` — one entry for `en` and `ar`              |
| `type`          | Yes             | `integer`, in `TenantTypeEnum` values 1–6                              |
| `is_active`     | Yes             | `in:0,1`                                                               |
| `phone`         | Yes             | `regex:/^\+\d{10,15}$/`, unique                                        |
| `code`          | No              | `nullable, string, max:255`, unique                                    |
| `email`         | No              | `nullable, email, max:255`, unique                                     |
| `image`         | No              | `image`, mimes `jpeg,png,jpg,svg`, **max 15000 KB = 15,360,000 bytes** |

## `TenantUpdatePayload`

Identical to create **minus `code`**, which has no rule in `UpdateTenantRequest` and no path to change it.
`code` must be stripped in the payload mapper, not merely hidden in the template (FR-021).

`email` and `phone` uniqueness ignore the record itself.

## Validation Summary

| Field           | Client-side, before submit                                                                 |
| --------------- | ------------------------------------------------------------------------------------------ |
| `{locale}.name` | Present, ≤ 255, for each of `en` and `ar`                                                  |
| `type`          | Selected; one of the six generated enum values                                             |
| `is_active`     | Selected                                                                                   |
| `phone`         | Present; matches `^\+\d{10,15}$` — reuse `shared/validators/phone-e164.validator`          |
| `email`         | When present, well-formed, ≤ 255                                                           |
| `image`         | Type in `jpeg/png/jpg/svg`; size ≤ 15,360,000 bytes — **not** the admin avatar's 5,120,000 |
| `code`          | Create only; ≤ 255                                                                         |

Server-side 422 keys map onto: `code`, `email`, `phone`, `type`, `is_active`, and `{locale}.name`.

## State Transitions

`is_active` has exactly one transition action: `PUT /tenants/{id}/toggle-is-active`, a **flip**, not a set.

```
active (1) ──toggle──> inactive (0)
inactive (0) ──toggle──> active (1)
```

Not idempotent. There is no deactivate/reactivate pair to fall back on, so the confirmation dialog plus disabling
the control while in flight are the only guards (FR-032, FR-033). The displayed state must not change until the
platform confirms (FR-033); a refusal retains the prior state (FR-034).

## `TenantListQuery`

Extends the shared `BaseListQuery`. **`sort` is never populated** (**A-001**, FR-013).

| Param      | Case  | Type                                                                          |
| ---------- | ----- | ----------------------------------------------------------------------------- |
| `page`     | snake | `number`                                                                      |
| `per_page` | snake | `number`, default 10                                                          |
| `search`   | camel | `string` — matches translated name, translated slug, `code`, `email`, `phone` |
| `type`     | camel | `TenantTypeEnum`                                                              |
| `isActive` | camel | `0 \| 1`                                                                      |

Empty values are omitted from the query string (FR-011). These are exactly `TenantFilter`'s three whitelisted
methods; no other filter exists, and **there is no `tenantId` filter** — the tenant _is_ the scope.

## Export / Import Job

Reuses the shared `ExportJobDispatch`, `ExportJobStatusResponse`, `ImportDispatch` and `ImportPreviewDispatch`
models unchanged, plus the generated `tenant-export-job-status` enum.

| Aspect                | Value                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- |
| Status wire form      | Enum **name** string: `QUEUED` / `PROCESSING` / `COMPLETED` / `FAILED` / `EXPIRED` |
| Job expiry            | 24 hours (`Modules/Tenant/config/config.php`)                                      |
| Zero-match export     | `400` with `tenant::app.export.no_tenants_found`, **no job** — start no polling    |
| Completed export adds | `expires_at`, `row_count`                                                          |
| Failed export adds    | `error`                                                                            |
| Import file           | `xlsx`/`xls`/`csv`, max 10240 KB = 10,485,760 bytes                                |
| `chunk_size`          | Optional integer 10–1000, default 500                                              |
| `override`            | Accepts `true`/`false`/`1`/`0` — wider than Admins' plain `1`/`0`; default `true`  |
| Real import           | Fire-and-forget: returns `{ job_id, file_name, file_size }`, **no status route**   |

## Deferred Entities

`WorkingHour`, `WorkingHourSlot`, `WorkingHoursUpdatePayload`, `TenantOwnersUpdatePayload` — **not modelled**.
Their write endpoints exist but no read path does (**D-001**). Adding the types now would invite a component to
consume them. They return with Stories 4 and 5.
