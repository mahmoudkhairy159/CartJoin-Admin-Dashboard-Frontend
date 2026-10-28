# Research: Geo / Areas

Everything below was verified by reading source in the in-repo backend checkout
(`Laravel-Multitenancy-Ecommerce-Single-DB/`) and this application's own `src/`. No item is
inferred from prose documentation.

## R1 — Route surface (27 operations)

Source: `Modules/Area/routes/admin-api.php:14-61`. Base `/api/admin/v1`, guard `admin-api`.

| Resource      | Operations                                                                                                                                                                                                                                                            |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Countries (8) | `GET /area/countries`, `GET /area/countries/list-dropdown`, `GET /area/countries/export`, `GET /area/countries/{country}`, `POST /area/countries`, `PUT /area/countries/{country}`, `DELETE /area/countries/{country}`, `PATCH /area/countries/{id}/toggle-is-active` |
| States (9)    | the same eight under `/area/states` plus `GET /area/states/country/{country_id}`                                                                                                                                                                                      |
| Cities (10)   | the same eight under `/area/cities` plus `GET /area/cities/country/{country_id}` and `GET /area/cities/state/{state_id}`                                                                                                                                              |

The static segments are registered **before** `Route::apiResource`, so none is swallowed by `show`.
The toggle route binds `{id}` while the resource routes bind `{country}`/`{state}`/`{city}`; this is
invisible to a client but must not be "normalised" through one shared path builder.

**Decision:** the two/three parent-scoped reads are **not consumed by this feature** (see R3).
23 of the 27 operations are wired; the three parent-scoped reads and nothing else are left unused,
and the service documents why.

## R2 — Response shapes

Sources: `Modules/Area/App/resources/Admin/**`.

- Collections emit `{ data: [...], pagination: { total, per_page, current_page, last_page, from, to } }`
  — the C1 shape `ApiClient.normalizeData()` already normalises into `Paginated<T>`.
- `CountryResource`: `id, code, phone_code, name, longitude, latitude, is_active, updated_at,
created_at, translations`.
- `StateResource`: adds `country_id` and `country_name` (only when the `country` relation is
  loaded), keeps `code`.
- `CityResource`: adds `country_id`, `state_id`, `country_name`, `state_name` (both `whenLoaded`).
- `translations` is Astrotomic's `getTranslationsArray()` —
  `{ "en": { "name": … }, "ar": { "name": … } }`, a locale-keyed **map**
  (`vendor/astrotomic/laravel-translatable/src/Translatable/Translatable.php:264`). It maps 1:1
  onto `TranslationMap<…>` and `translationField()` already in `@shared/utils/translations`.
- Dropdown resources emit `{ id, name }` only (`app/Traits/AdminDropdownResourceTrait.php:12-24`).
- Every write (create, update, delete, toggle) is **message-only**: `{ message, statusCode,
success }` with no `data` (`BaseController.php` `messageResponse` path). Create is `201`, the
  rest `200`.

### Column selects narrow the index rows

`indexSelected()` restricts the underlying query, so fields the resource declares are `null` on
index responses:

| Resource | Selected on index                                                      | Therefore null on index               |
| -------- | ---------------------------------------------------------------------- | ------------------------------------- |
| Country  | `id, code, phone_code, is_active, created_at`                          | `longitude`, `latitude`, `updated_at` |
| State    | `id, country_id, code, is_active, created_at`                          | `longitude`, `latitude`, `updated_at` |
| City     | `id, state_id, country_id, longitude, latitude, is_active, created_at` | `updated_at`                          |

`showWith()` uses no `showSelected()`, so the detail response is complete. **The list models must
not declare the fields the list cannot deliver**; the detail models add them. This mirrors how
`TenantBranchListItem` already handles `B-001`.

## R3 — Cascading feed: dropdown, not parent-scoped read

| Feed                             | Filters honoured                             | Page size default | Row shape            |
| -------------------------------- | -------------------------------------------- | ----------------- | -------------------- |
| `GET /area/states/country/{id}`  | **none** (`StateController.php:120-133`)     | 10                | full `StateResource` |
| `GET /area/cities/country/{id}`  | **none**                                     | 10                | full `CityResource`  |
| `GET /area/cities/state/{id}`    | **none**                                     | 10                | full `CityResource`  |
| `GET /area/states/list-dropdown` | `search`, `isActive`, `countryId`            | 10                | `{id,name}`          |
| `GET /area/cities/list-dropdown` | `search`, `isActive`, `countryId`, `stateId` | 10                | `{id,name}`          |

`frontend-implementation-plan.md:629` prescribes the parent-scoped reads. Those reads cannot
search, cannot filter, and cap at ten rows without an explicit `per_page`. The dropdown feeds do
everything the picker needs and return a tenth of the payload.

**Decision (deviation, recorded):** pickers use `list-dropdown` with an explicit `per_page` and the
parent id as a filter. `AdminDropdown::perPageFromRequestDefault(10)` means an omitted `per_page`
silently returns ten arbitrary rows ordered by `created_at desc`
(`CustomBaseRepository::applyDefaultSorting()`), so `per_page` is **always** sent.

## R4 — Active scope does not apply to this guard

`app/Scopes/ActiveScope.php:15-23` short-circuits for `admin-api`. Every admin geo read — index,
show, dropdown — returns inactive rows. Only the tenant/vendor/user surfaces pin `isActive => 1`
(`GeoReadController::listFilters()`).

**Decision:** pickers do **not** send `isActive=1`. Hiding inactive rows would break editing a city
whose state was later deactivated: `entity-select.resolveSelectedLabel()` fetches one page with no
search and, failing to find the id, falls back to rendering `#34`. Inactive options are offered and
labelled.

## R5 — Toggle semantics

`toggleIsActive()` reads the row and writes `! $row->is_active`
(`CountryRepository.php:96-101`, `StateRepository.php:146-151`, `CityRepository.php:44-49`). The
client cannot request a target state and a double submission flips twice. The response carries no
new status.

**Decision:** the control is disabled while in flight and the list/detail is refetched afterwards.
No optimistic update. `CrudApiService.toggleActive()`'s default verb is already `PATCH` and its
default path `toggle-is-active`, so no override is needed — this is the first resource where the
base defaults are exactly right.

## R6 — Export is synchronous and 400s on an empty set

`CountryService::export()` (and the state/city equivalents) counts first and, on zero rows, returns
`['success' => false, 'message' => 'area::app.export.no_countries_found', 'data' =>
['estimated_count' => 0]]`, which `BaseController::handleImportResult()` renders as a **400 error
envelope**. Otherwise `Excel::download()` streams an `.xlsx`. There is no throttle middleware on
these routes.

Because the request is issued with `responseType: 'blob'`, that JSON arrives as a `Blob`;
`mapHttpError()` sees `error.error instanceof Blob`, finds no `message`, and degrades to
`errors.generic` (`core/interceptors/error.interceptor.ts:78-83`). The blob must be read as text
and parsed at the call site.

`exportFilters()` is not overridden, so `request()->all()` is used and the export honours the same
filters as the list. Chunk size is fixed at 1000 server-side.

**Decision:** `ExportButtonComponent` gains a `mode` input. `mode="sync"` performs a single
`GET …/export` as a blob, saves it on success, and on failure reads the blob as text, parses the
JSON envelope, and renders the platform's own message as an **informational** state when the
statusCode is 400, or as an error otherwise. The async path is untouched — this feature must not
regress Admins/Tenants/Branches exports.

## R7 — Filters and sorting

- Countries: `search`, `isActive` (`CountryController::indexFilters()`; `CountryFilter` implements
  `search` over translated name **or** `code`, and `isActive`).
- States: `search`, `isActive`, `countryId`.
- Cities: `search`, `isActive`, `countryId`, `stateId`.
- No `code` filter exists on countries despite `documentation/modules/area.md:152` claiming one.
- `tucker-eric/eloquentfilter` silently drops unknown keys, so an unbacked control looks like it
  works and filters nothing. Only the keys above are ever emitted.
- No controller overrides `indexSortableColumns()`, so the base whitelist applies: `id`,
  `created_at`, `updated_at` (`BaseController.php:77-80`). Anything else falls back to
  `created_at desc`. **No name/code column is offered as sortable.**

## R8 — Validation

Create and update rules are **identical** at every level — no `sometimes` anywhere, so `PUT` is a
full replacement and every required field must be resent.

| Field                    | Country                                    | State                           | City                            |
| ------------------------ | ------------------------------------------ | ------------------------------- | ------------------------------- |
| `{locale}.name`          | required, string, max 255                  | same                            | same                            |
| `code`                   | required, unique (self-excluded on update) | nullable                        | —                               |
| `phone_code`             | required, no format rule                   | —                               | —                               |
| `country_id`             | —                                          | required, `exists:countries,id` | required, `exists:countries,id` |
| `state_id`               | —                                          | —                               | required, `exists:states,id`    |
| `longitude` / `latitude` | required, **string**                       | required, **string**            | required, **string**            |
| `is_active`              | required, `in:0,1`                         | same                            | same                            |

`longitude`/`latitude` are `['required','string']` over `DECIMAL(10,7)` columns. A JSON **number**
fails validation. Responses echo DB precision (`"46.6753000"`), so a submitted value must never be
string-compared against the response. Same discipline as money.

422 bodies use dotted locale keys (`en.name`, `ar.name`) and must be mapped into the translatable
form group. The toggle endpoints take no body and no request class.

## R9 — Cascade deletes are silent

`states.country_id` and `cities.{state_id,country_id}` are all `constrained(...)->onDelete('cascade')`
(`…create_states_table.php:52`, `…create_cities_table.php:94-95`). Deleting one country removes
every state and city beneath it, with a message-only 200 and no warning from the API. There is no
impact-preview endpoint.

**Decision:** the country/state delete confirmation fetches `pagination.total` from
`GET /area/states?countryId=` and `GET /area/cities?countryId=|stateId=` with `per_page=1` and
names both counts in the dialog. If either count fails, the dialog still shows the cascade warning
without numbers.

## R10 — `state_id` is not correlated to `country_id` (backend gap)

`StoreCityRequest.php:25-26` checks both ids with bare `exists:`. A city can be persisted with a
state belonging to a different country and the API returns 201. Today only the UI prevents it.

**Decision (backend change B2):** add
`Rule::exists('states', 'id')->where('country_id', $this->input('country_id'))` to the city store
and update requests. Additive, backward-compatible for any correct payload, and it returns the
standard 422 shape on `state_id`.

## R11 — Address geography is opaque on consuming screens (backend gap)

- `BranchAddressResource` and `BaseTenantAdminAddressResource` / `TenantAdminAddressResource` emit
  `city_id`, `state_id`, `country_id` and **no names**.
- Neither `BranchAddress` nor `TenantAdminAddress` declares `country()` / `state()` / `city()`
  relations, so no name can be loaded even on request.
- `StoreTenantAdminRequest.php:57-59` accepts `address.city_id|state_id|country_id` as
  `['nullable','integer']` — **no `exists:` rule at all**, and no correlation.
- `ValidatesBranchAddress` deliberately accepts none of the three from either branch surface, so the
  branch form must stay read-only on geography.
- `TenantAdminService::updateOne()` writes the address with `updateOrCreate()` over only the keys
  present in the payload, so omitting geography leaves stored values untouched — today's frontend
  omission is not destructive, merely invisible.

**Decisions (backend changes B1, B3):**

- **B1** — add `country()`, `state()`, `city()` `BelongsTo` relations to both address models; emit
  `country_name` / `state_name` / `city_name` behind `whenLoaded()` on all three address resources;
  add `address.country`, `address.state`, `address.city` (with their `translations`) to the branch
  controller's `indexWith()`/`showWith()` and the tenant-admin controller's `showWith()`. Purely
  additive keys — no existing key changes.
- **B3** — tighten `address.country_id`/`state_id`/`city_id` on the tenant-admin store and update
  requests to `exists:` plus correlation (state within country, city within state), keeping them
  nullable.

## R12 — Frontend building blocks that already exist

Reused unchanged: `ApiClient`, `CrudApiService`, `ListPageController`, `createCrudRoutes`,
`DataTableComponent`, `FilterBarComponent` (both `select` and `entity` filter kinds),
`EntitySelectComponent`, `TranslatableInputComponent`, `StatusChipComponent`,
`EntityCardComponent`, `InfoCardComponent`, `DetailPageComponent`, `DetailHeaderComponent`,
`EmptyStateComponent`, `ErrorStateComponent`, `LoadingBlockComponent`, `NotFoundStateComponent`,
`createConfirmAction`, `createAsyncFormSubmit`, `focusFirstInvalidControl`, `formWriteOptions`,
`HasPermissionDirective`, `permissionGuard`, `unsavedChangesGuard`, `translatedComputed`.

Two additions only:

1. **`ExportButtonComponent` sync mode** (R6). Generic, because ten more resources need it.
2. **`GeoCascadeComponent`** — a `country → state → city` control in `shared/components/`, not in
   the geo feature folder, because tenant admins (and later vendor/user addresses) consume it.
   Built from three `EntitySelectComponent`s so the Tagus look is inherited rather than restyled.

## R13 — Naming and placement

- Feature folder: `src/app/features/geo/` with `countries/`, `states/`, `cities/` subtrees and
  shared `geo.permissions.ts` / `geo.routes.ts`, matching `frontend-implementation-plan.md:201`.
- Routes `/geo/countries`, `/geo/states`, `/geo/cities`.
- i18n namespace `geo`, with `geo.countries.*`, `geo.states.*`, `geo.cities.*` and shared
  `geo.cascade.*`.
- Nav group `nav.geo` under the existing `Main` section.
- Feature doc renamed `admin-dashboard-frontend-documentation/features/geo-areas.md` → `admin-dashboard-frontend-documentation/features/area.md`,
  with the two inbound links (`currencies.md`, `core-config.md`) updated.

## R14 — Client-side caching

`frontend-implementation-plan.md:626-628`: reference data is cached per session, entity lists never.
Dropdown feeds are cached with `shareReplay(1)` keyed by resource + parent id + locale; any
create/update/delete/toggle of a level invalidates that level **and every level beneath it**,
mirroring what the server does to its own keys and covering the cascade delete in R9. Paginated
list screens are never cached.
