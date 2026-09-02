import { I18nService } from '@core/i18n/i18n.service';
import { CurrencyListItem } from '@domain/models/currency.model';
import { CityListItem, CountryListItem, StateListItem } from '@domain/models/geo.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';

/**
 * The `is_active` label map every geo screen renders through `status-chip`.
 *
 * `is_active` is a `0 | 1` tinyint, not a backed enum — there is no enum to
 * generate for it — so the dictionary is local and comes from i18n rather than
 * from `@domain/enums`.
 */
export function geoStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('geo.status.active'),
    0: i18n.instant('geo.status.inactive'),
  };
}

/** The status filter, shared by all three levels. */
export function geoStatusFilter(i18n: I18nService): FilterDefinition {
  return {
    key: 'isActive',
    label: i18n.instant('geo.filters.status'),
    options: [
      { label: i18n.instant('geo.status.active'), value: 1 },
      { label: i18n.instant('geo.status.inactive'), value: 0 },
    ],
  };
}

/**
 * The only sort fields the platform honours.
 *
 * No Area controller overrides `indexSortableColumns()`, so anything outside
 * `id` / `created_at` / `updated_at` silently falls back to `created_at desc`.
 * Offering a name or code sort would be a control that appears to work and does
 * nothing.
 */
export function geoSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('geo.sort.field'),
    directionLabel: i18n.instant('geo.sort.direction'),
    noneLabel: i18n.instant('geo.sort.none'),
    ascendingLabel: i18n.instant('geo.sort.ascending'),
    descendingLabel: i18n.instant('geo.sort.descending'),
    options: [
      { label: i18n.instant('geo.sort.options.id'), value: 'id' },
      { label: i18n.instant('geo.sort.options.createdAt'), value: 'created_at' },
      { label: i18n.instant('geo.sort.options.updatedAt'), value: 'updated_at' },
    ],
  };
}

export function buildCountryColumns(
  i18n: I18nService,
): readonly DataTableColumn<CountryListItem>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'code', header: i18n.instant('geo.country.columns.code') },
    {
      reference: (row: CountryListItem) => ({ type: 'country', id: row.id }),
      key: 'name',
      header: i18n.instant('geo.country.columns.name'),
    },
    {
      key: 'timezone',
      header: i18n.instant('geo.country.columns.timezone'),
      cell: (country) => country.timezone ?? i18n.instant('geo.emptyValue'),
    },
    {
      key: 'currency',
      header: i18n.instant('geo.country.columns.currency'),
      cell: (country) => countryCurrencyLabel(country.currency, i18n),
    },
    { key: 'phone_code', header: i18n.instant('geo.country.columns.phoneCode') },
    { key: 'is_active', header: i18n.instant('geo.columns.status') },
    { key: 'actions', header: i18n.instant('geo.columns.actions') },
  ];
}

export function buildStateColumns(
  i18n: I18nService,
  options: { includeCountry?: boolean } = {},
): readonly DataTableColumn<StateListItem>[] {
  const includeCountry = options.includeCountry !== false;
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row: StateListItem) => ({ type: 'state', id: row.id }),
      key: 'name',
      header: i18n.instant('geo.state.columns.name'),
    },
    {
      key: 'code',
      header: i18n.instant('geo.state.columns.code'),
      // The only nullable text field in the feature.
      cell: (state) => state.code ?? i18n.instant('geo.emptyValue'),
    },
    ...(includeCountry
      ? [
          {
            reference: (row: StateListItem | CityListItem) => ({
              type: 'country' as const,
              id: row.country_id,
            }),
            key: 'country_name' as const,
            header: i18n.instant('geo.columns.country'),
          },
        ]
      : []),
    { key: 'is_active', header: i18n.instant('geo.columns.status') },
    { key: 'actions', header: i18n.instant('geo.columns.actions') },
  ];
}

export function buildCityColumns(
  i18n: I18nService,
  options: { includeCountry?: boolean; includeState?: boolean } = {},
): readonly DataTableColumn<CityListItem>[] {
  const includeCountry = options.includeCountry !== false;
  const includeState = options.includeState !== false;
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row: CityListItem) => ({ type: 'city', id: row.id }),
      key: 'name',
      header: i18n.instant('geo.city.columns.name'),
    },
    ...(includeState
      ? [
          {
            reference: (row: StateListItem | CityListItem) => ({
              type: 'state' as const,
              id: (row as CityListItem).state_id,
            }),
            key: 'state_name' as const,
            header: i18n.instant('geo.columns.state'),
          },
        ]
      : []),
    ...(includeCountry
      ? [
          {
            reference: (row: StateListItem | CityListItem) => ({
              type: 'country' as const,
              id: row.country_id,
            }),
            key: 'country_name' as const,
            header: i18n.instant('geo.columns.country'),
          },
        ]
      : []),
    { key: 'is_active', header: i18n.instant('geo.columns.status') },
    { key: 'actions', header: i18n.instant('geo.columns.actions') },
  ];
}

export function buildCountryFilters(
  i18n: I18nService,
  currencySource: EntitySelectSource,
): readonly FilterDefinition[] {
  // Deliberately no `code` filter. `CountryFilter` implements `search`,
  // `isActive` and `currencyId` only; `search` already matches the code.
  return [
    geoStatusFilter(i18n),
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('geo.filters.currency'),
      source: currencySource,
    },
  ];
}

export function buildStateFilters(
  i18n: I18nService,
  countrySource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    geoStatusFilter(i18n),
    {
      kind: 'entity',
      key: 'countryId',
      label: i18n.instant('geo.filters.country'),
      source: countrySource,
    },
  ];
}

export function buildCityFilters(
  i18n: I18nService,
  countrySource: EntitySelectSource,
  stateSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    geoStatusFilter(i18n),
    {
      kind: 'entity',
      key: 'countryId',
      label: i18n.instant('geo.filters.country'),
      source: countrySource,
    },
    {
      kind: 'entity',
      key: 'stateId',
      label: i18n.instant('geo.filters.state'),
      source: stateSource,
    },
  ];
}

export function countryCurrencyLabel(
  currency: CurrencyListItem | null | undefined,
  i18n: I18nService,
): string {
  if (!currency) {
    return i18n.instant('geo.country.currency.empty');
  }
  return currency.code ? `${currency.name} (${currency.code})` : currency.name;
}
