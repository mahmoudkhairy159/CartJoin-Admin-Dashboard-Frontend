# Data Model: Geo / Areas

TypeScript shapes for `src/app/domain/models/geo.model.ts` and the three feature payload/filter
models. Every field is justified by the resource, request or column select named in `research.md`.

## Shared

```ts
/** `{ "en": { name }, "ar": { name } }` — Astrotomic's locale-keyed map (R2). */
export type GeoTranslations = TranslationMap<{ name: string | null }>;

/** `{id,name}` from every `…/list-dropdown` (R2). Reuses the existing DropdownOption. */
// import { DropdownOption } from '@domain/models/dropdown-option.model';
```

`is_active` is a `0 | 1` tinyint everywhere, never a boolean.
`longitude` / `latitude` are **strings** end-to-end (R8) — never `parseFloat`ed for round-tripping.

## Country

```ts
/** One row of `GET /area/countries`. */
export interface CountryListItem {
  id: number;
  code: string;
  phone_code: string | null;
  /** Resolved for `Accept-Language`. */
  name: string;
  is_active: 0 | 1;
  created_at: string;
  translations: GeoTranslations;
}

/**
 * `GET /area/countries/{country}`. The index select omits the coordinate and
 * `updated_at` columns (R2), so they exist only here.
 */
export interface Country extends CountryListItem {
  longitude: string | null;
  latitude: string | null;
  updated_at: string;
}

/** Identical for create and update — there is no `sometimes` rule (R8). */
export interface CountryPayload {
  en: { name: string };
  ar: { name: string };
  code: string;
  phone_code: string;
  longitude: string;
  latitude: string;
  is_active: 0 | 1;
}

export interface CountryFilters {
  isActive: 0 | 1;
}
```

## State

```ts
export interface StateListItem {
  id: number;
  country_id: number;
  /** Present because `country` is eager-loaded on both index and show (R2). */
  country_name?: string;
  code: string | null;
  name: string;
  is_active: 0 | 1;
  created_at: string;
  translations: GeoTranslations;
}

export interface State extends StateListItem {
  longitude: string | null;
  latitude: string | null;
  updated_at: string;
}

export interface StatePayload {
  en: { name: string };
  ar: { name: string };
  country_id: number;
  /** The only optional field in the whole feature (R8). */
  code: string | null;
  longitude: string;
  latitude: string;
  is_active: 0 | 1;
}

export interface StateFilters {
  isActive: 0 | 1;
  countryId: number;
}
```

## City

```ts
export interface CityListItem {
  id: number;
  country_id: number;
  state_id: number;
  country_name?: string;
  state_name?: string;
  /** Cities are the one level whose index select keeps the coordinates (R2). */
  longitude: string | null;
  latitude: string | null;
  name: string;
  is_active: 0 | 1;
  created_at: string;
  translations: GeoTranslations;
}

export interface City extends CityListItem {
  updated_at: string;
}

export interface CityPayload {
  en: { name: string };
  ar: { name: string };
  country_id: number;
  state_id: number;
  longitude: string;
  latitude: string;
  is_active: 0 | 1;
}

export interface CityFilters {
  isActive: 0 | 1;
  countryId: number;
  stateId: number;
}
```

`search` comes from the shared `BaseListQuery`; no level declares a filter the backend does not
implement (R7).

## Address geography (consuming screens)

Added to `BranchAddress` in `@domain/models/tenant-branch.model` and `TenantAdminAddress` in
`@domain/models/tenant-admin.model`, behind backend change **B1**:

```ts
/** Resolved names, emitted only when the relation is loaded. Optional, never assumed. */
export interface AddressGeoNames {
  country_name?: string | null;
  state_name?: string | null;
  city_name?: string | null;
}
```

`BranchAddress` and `TenantAdminAddress` each extend this. The three ids stay exactly as they are.
`TenantAdminAddressPayload` already declares the three ids; nothing is added to it.

## Sorting

`sortBy` is only ever emitted with `id`, `created_at` or `updated_at` (R7). The list views declare
`sortableColumns` accordingly and never mark a name, code or phone-code column sortable.
