# Phase 1 Data Model: Tenancy — Branches, Trading Hours & Owners

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Date**: 2026-08-21

Shapes taken from `BaseTenantBranchResource`, `TenantBranchResource`, `BranchAddressResource`,
`StoreTenantBranchRequest`, `UpdateTenantBranchRequest`, `UpdateWorkingHoursRequest`,
`UpdateTenantOwnerRequest` and `TenantBranchFilter`.

---

## `TenantBranchListItem` — one row of `GET /tenant-branches`

The list query selects only `['id', 'tenant_id']`, so every other scalar is empty. Relations are unaffected —
`indexWith()` eager-loads `tenant`, `address`, `createdBy` and `updatedBy`, and those arrive in full.

| Field                       | Type                 | Notes                                                                       |
| --------------------------- | -------------------- | --------------------------------------------------------------------------- |
| `id`                        | `number`             |                                                                             |
| `tenant_id`                 | `number`             |                                                                             |
| `name`                      | `string`             | Current locale's translation (relation-backed, so unaffected by the select) |
| `slug`                      | `string`             | Same                                                                        |
| `address`                   | `BranchAddress`      | Eager-loaded relation — **populated**                                       |
| `tenant`                    | `BranchOwningTenant` | Eager-loaded relation — **populated**. This is what satisfies FR-012        |
| `created_by` / `updated_by` | `AuditActor \| null` | Eager-loaded — populated                                                    |
| ~~`phone`~~                 | —                    | **Always `null`** — column not selected (**B-001**)                         |
| ~~`email`~~                 | —                    | **Always `null`** — same                                                    |
| ~~`created_at`~~            | —                    | **Always `null`** — same                                                    |
| ~~`updated_at`~~            | —                    | **Always `null`** — same                                                    |

Omit the four struck fields from the type entirely, so no component can read them by accident. The list
component spec asserts no column renders them.

## `TenantBranch` — `GET /tenant-branches/{id}`

**Identical to the list item.** `showSelected()` also returns `['id', 'tenant_id']`, so the detail view has
exactly the same four empty fields (**B-001**). This is the unusual part: unlike every other resource in the
application, the branch detail is no richer than its list row. `translations` _is_ present on detail — the
detail resource builds it directly rather than gating it behind `whenLoaded`.

| Field                    | Type                        | Notes                                                               |
| ------------------------ | --------------------------- | ------------------------------------------------------------------- |
| _(all list-item fields)_ |                             | Same population, same four gaps                                     |
| `translations`           | `TenantBranchTranslation[]` | Present on detail only; source for the edit form's per-locale names |

## `BranchOwningTenant`

The tenant summary embedded on every branch row. Everything an owning-tenant cell needs, with no extra request.

| Field       | Type             |
| ----------- | ---------------- |
| `id`        | `number`         |
| `name`      | `string`         |
| `slug`      | `string`         |
| `email`     | `string \| null` |
| `phone`     | `string \| null` |
| `image_url` | `string \| null` |

## `BranchAddress`

| Field                               | Type                | Writable from this surface?       |
| ----------------------------------- | ------------------- | --------------------------------- |
| `address`                           | `string`            | **Yes** — required, ≤ 5000        |
| `latitude`                          | `number`            | **Yes** — required, −90..90       |
| `longitude`                         | `number`            | **Yes** — required, −180..180     |
| `id`, `tenant_id`, `branch_id`      | `number`            | No — server-assigned              |
| `type`                              | `BranchAddressType` | **No** — display only (**A-006**) |
| `label`, `phone`, `postal_code`     | `string \| null`    | **No** — display only             |
| `city_id`, `state_id`, `country_id` | `number \| null`    | **No** — display only             |
| `created_at`, `updated_at`          | `string`            | No                                |

Only three of these are accepted by either branch form request. The rest are read-only and must never be
rendered as editable controls.

## `TenantBranchTranslation`

| Field    | Type           |
| -------- | -------------- |
| `locale` | `'en' \| 'ar'` |
| `name`   | `string`       |
| `slug`   | `string`       |

## `TenantBranchCreatePayload`

| Field               | Required        | Rule                                                                       |
| ------------------- | --------------- | -------------------------------------------------------------------------- |
| `tenant_id`         | Yes             | Must exist                                                                 |
| `{locale}.name`     | Yes, per locale | `required, string, max:255`, **unique within this tenant for this locale** |
| `address.address`   | Yes             | `string, max:5000`                                                         |
| `address.latitude`  | Yes             | `numeric, between:-90,90`                                                  |
| `address.longitude` | Yes             | `numeric, between:-180,180`                                                |
| `phone`             | No              | `nullable`, `^\+\d{10,15}$`, ≤ 255                                         |
| `email`             | No              | `nullable, email, max:255`                                                 |

## `TenantBranchUpdatePayload`

Identical **minus `tenant_id`**, which has no rule in the update request and no path to change it (**A-004**).
It must be stripped by the payload mapper, not merely hidden in the template (FR-022).

Name uniqueness on update excludes the branch being edited.

## Validation Summary

| Field               | Client-side, before submit                                                                          |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `tenant_id`         | Create only; required; selected from the tenant dropdown                                            |
| `{locale}.name`     | Present, ≤ 255, for each of `en` and `ar`. Uniqueness is **not** reproduced client-side (**A-005**) |
| `address.address`   | Present, ≤ 5000                                                                                     |
| `address.latitude`  | Present, −90 ≤ v ≤ 90 (inclusive)                                                                   |
| `address.longitude` | Present, −180 ≤ v ≤ 180 (inclusive)                                                                 |
| `phone`             | When present, matches `^\+\d{10,15}$` — reuse `shared/validators/phone-e164.validator`              |
| `email`             | When present, well-formed, ≤ 255                                                                    |

422 keys map onto: `tenant_id`, `{locale}.name`, `address.address`, `address.latitude`,
`address.longitude`, `phone`, `email`.

## `TenantBranchListQuery`

Extends the shared `BaseListQuery`. **`sort` is never populated** (**A-001**, FR-014).

| Param                | Case  | Type                 | Applied?                                                              |
| -------------------- | ----- | -------------------- | --------------------------------------------------------------------- |
| `page`               | snake | `number`             | Yes                                                                   |
| `per_page`           | snake | `number`, default 10 | Yes                                                                   |
| `search`             | camel | `string`             | **Yes** — matches translated name/slug, phone, email, and the address |
| `tenantId`           | camel | `number`             | **Yes**                                                               |
| ~~`createdBetween`~~ | —     | —                    | **No — silently discarded (B-004). Not modelled.**                    |
| ~~`createdBy`~~      | —     | —                    | **No — same**                                                         |
| ~~`updatedBy`~~      | —     | —                    | **No — same**                                                         |

Only the two applied filters exist on the type. Modelling the other three would invite a control to bind to
them.

Note the asymmetry: `search` matches on `phone` and `email` server-side even though **B-001** means neither is
ever returned. A branch is findable by a phone number the interface can never display.

## `WorkingDay` — the trading-hours payload

Submitted as `working_days`, always all seven entries (FR-038).

| Field     | Type            | Rule                                                                      |
| --------- | --------------- | ------------------------------------------------------------------------- |
| `day`     | `WeekDay`       | Required; one of the generated enum's values                              |
| `is_open` | `0 \| 1`        | Required                                                                  |
| `slots`   | `WorkingSlot[]` | Required when the day is open — **enforced client-side only** (**B-002**) |

### `WorkingSlot`

| Field  | Type     | Rule                                                                                            |
| ------ | -------- | ----------------------------------------------------------------------------------------------- |
| `from` | `string` | `HH:mm`, 24-hour, no seconds                                                                    |
| `to`   | `string` | `HH:mm`; must be strictly later than `from` — **client-side only**, the platform does not check |

### `WorkingHour` / `WorkingHourSlot` read shapes

Tenant show returns `{ id, day, day_name, is_open, slots }`; each slot is `{ id, from, to }`. The
read shape carries ids and `day_name`, while the replace-all write shape above does not. Closed days
carry `slots: []`.

## `TenantOwnersPayload`

| Field       | Type       | Rule                                                                                                   |
| ----------- | ---------- | ------------------------------------------------------------------------------------------------------ |
| `owner_ids` | `number[]` | Required array; may be empty to replace the tenant with a zero-owner set (corrected **B-003**, FR-044) |

Each id must exist as a tenant administrator. The platform does **not** check that the administrator belongs to
the tenant being edited, so a successful save is not evidence of correct scoping (FR-046).

Tenant show returns current owners as nested `BaseTenantAdminResource` rows, including at least id,
name and email for identifiable preselection.

## `TenantAdminOption` — minimal, for the owners picker only

Feature 005 replaces this with the full `TenantAdmin` model (**R-103**, **OPEN-13**).

| Field       | Type             |
| ----------- | ---------------- |
| `id`        | `number`         |
| `name`      | `string`         |
| `email`     | `string`         |
| `image_url` | `string \| null` |

## Export / Import Job

Reuses the shared job models unchanged, plus the generated `tenant-branch-export-job-status` enum. Branches
expose the **complete** six-route set, unlike tenant administrators (**R-104**).

| Aspect           | Value                                                                              |
| ---------------- | ---------------------------------------------------------------------------------- |
| Status wire form | Enum **name** string: `QUEUED` / `PROCESSING` / `COMPLETED` / `FAILED` / `EXPIRED` |
| Job expiry       | 24 hours                                                                           |
| Import file      | `xlsx` / `xls` / `csv`, max 10240 KB                                               |

## State Transitions

**None.** Branches have no active state and no `toggle-is-active` route (**R-105**). The only lifecycle
transition is deletion.
