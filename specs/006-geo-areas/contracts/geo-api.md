# Contract: Geo API surface

Base `/api/admin/v1` · guard `admin-api` · verified against `Modules/Area/routes/admin-api.php:14-61`.

## Service methods

`CountriesApiService`, `StatesApiService`, `CitiesApiService` each extend
`CrudApiService<TDetail, number, TListItem>` with `resourcePath` `area/countries`, `area/states`,
`area/cities`. The base class defaults (`PATCH`, `toggle-is-active`) are correct as-is, so no
`CrudApiOptions` are passed.

| Method                        | Verb + path                                                                 | Notes                                                                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list(query)`                 | `GET /area/{r}`                                                             | Emits only the whitelisted filters for that level plus `page`, `per_page`, `sortBy`, `sortDirection`.                                               |
| `show(id)`                    | `GET /area/{r}/{id}`                                                        |                                                                                                                                                     |
| `create(payload)`             | `POST /area/{r}`                                                            | 201, message-only. Resolves `undefined`.                                                                                                            |
| `update(id, payload)`         | `PUT /area/{r}/{id}`                                                        | Full replacement (R8). Message-only.                                                                                                                |
| `destroy(id)`                 | `DELETE /area/{r}/{id}`                                                     | Message-only. Cascades (R9).                                                                                                                        |
| `toggleActive(id)`            | `PATCH /area/{r}/{id}/toggle-is-active`                                     | Inherited default. Message-only; caller refetches.                                                                                                  |
| `listDropdown(query)`         | `GET /area/{r}/list-dropdown`                                               | **Overridden.** Always sends an explicit `per_page` (default 100) plus `search` and, for states/cities, the parent id. Never sends `isActive` (R4). |
| `downloadSyncExport(filters)` | `GET /area/{r}/export`                                                      | Inherited. `responseType: blob`.                                                                                                                    |
| `childCount(...)`             | `GET /area/states?countryId=…&per_page=1` / `GET /area/cities?…&per_page=1` | Reads `pagination.total` for the cascade-delete dialog (R9).                                                                                        |

Not wired, deliberately: `GET /area/states/country/{id}`, `GET /area/cities/country/{id}`,
`GET /area/cities/state/{id}` — see research R3. The services carry a comment saying so.

## Query parameters emitted

| Level     | Params                                                              |
| --------- | ------------------------------------------------------------------- |
| Countries | `page`, `per_page`, `search`, `isActive`, `sortBy`, `sortDirection` |
| States    | the above plus `countryId`                                          |
| Cities    | the above plus `countryId`, `stateId`                               |

`sortBy` is emitted only for `id`, `created_at`, `updated_at`.

## Error contract

| Status | Where                                              | Rendering                                                                                                                     |
| ------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 422    | create/update                                      | Field mapping including dotted `en.name` / `ar.name`; `country_id` / `state_id` `exists` failures land on the cascade selects |
| 404    | show/update/destroy/toggle with an unknown id      | Not-found state. Never a logout.                                                                                              |
| 400    | export with an empty filtered set                  | Blob read as text, envelope parsed, platform message shown as an **informational** state                                      |
| 403    | permission denied                                  | `/forbidden` on route entry; controls hidden so a 403 is unreachable in practice                                              |
| 500    | index failure, or a delete blocked by a constraint | Error state + retry; delete shows the "may still be in use" copy                                                              |
| 401    | expired token                                      | Existing one-refresh-and-replay policy                                                                                        |

429 never occurs — there is no throttle middleware on these routes.

## Backend changes (this feature)

### B1 — resolved geography names on address resources (additive)

`Modules/Tenant/App/Models/BranchAddress.php`, `Modules/TenantAdmin/App/Models/TenantAdminAddress.php`
gain `country()`, `state()`, `city()` `BelongsTo` relations.

`Modules/Tenant/App/resources/Admin/BranchAddress/BranchAddressResource.php`,
`Modules/TenantAdmin/App/resources/Admin/TenantAdminAddress/{Base,}TenantAdminAddressResource.php`
gain, after the existing id keys:

```php
'country_name' => $this->whenLoaded('country', fn () => $this->country?->name),
'state_name'   => $this->whenLoaded('state',   fn () => $this->state?->name),
'city_name'    => $this->whenLoaded('city',    fn () => $this->city?->name),
```

Eager loads added:

- `Modules/Tenant/App/Http/Controllers/Admin/TenantBranchController::indexWith()` and `showWith()`
  gain `address.country.translations`, `address.state.translations`, `address.city.translations`.
- `Modules/TenantAdmin/App/Http/Controllers/Admin/TenantAdminController::showWith()` gains the same
  three under `address.`.

No existing key changes type or disappears, so every shipped screen is unaffected.

### B2 — a city's state must belong to its country

`Modules/Area/App/Http/Requests/Admin/City/{Store,Update}CityRequest.php`:

```php
$rules['state_id'] = [
    'required',
    Rule::exists('states', 'id')->where('country_id', $this->input('country_id')),
];
```

422 on `state_id` for a mismatched pair; unchanged for a correct one.

### B3 — tenant-admin address geography must exist and correlate

`Modules/TenantAdmin/App/Http/Requests/Admin/TenantAdmin/{Store,Update}TenantAdminRequest.php`:

```php
'address.country_id' => ['nullable', 'integer', 'exists:countries,id'],
'address.state_id'   => ['nullable', 'integer', Rule::exists('states', 'id')
    ->where('country_id', $this->input('address.country_id'))],
'address.city_id'    => ['nullable', 'integer', Rule::exists('cities', 'id')
    ->where('state_id', $this->input('address.state_id'))],
```

All three stay nullable, so an address submitted without geography is unaffected. The correlation
rules only bite when the dependent id is actually supplied.

### Backend tests

- `Modules/Area/Tests/Feature/CityGeoIntegrityTest.php` — a mismatched `state_id`/`country_id`
  pair returns 422 on `state_id`; a matched pair returns 201.
- `Modules/TenantAdmin/Tests/Feature/TenantAdminAddressGeoTest.php` — a non-existent
  `address.city_id` returns 422; a city belonging to a different state returns 422; a correct
  triple persists and the show response carries `country_name`, `state_name`, `city_name`.
- `Modules/Tenant/Tests/Feature/…` branch show/index assertion that the three name keys are present
  when the address has geography and absent-or-null when it does not.
