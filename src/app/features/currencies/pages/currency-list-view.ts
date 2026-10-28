import { I18nService } from '@core/i18n/i18n.service';
import { CurrencyListItem } from '@domain/models/currency.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function currencyStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('currencies.status.active'),
    0: i18n.instant('currencies.status.inactive'),
  };
}

export function currencyStatusFilter(i18n: I18nService): FilterDefinition {
  return {
    key: 'isActive',
    label: i18n.instant('currencies.filters.status'),
    options: [
      { label: i18n.instant('currencies.status.active'), value: 1 },
      { label: i18n.instant('currencies.status.inactive'), value: 0 },
    ],
  };
}

export function currencySortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('currencies.sort.field'),
    directionLabel: i18n.instant('currencies.sort.direction'),
    noneLabel: i18n.instant('currencies.sort.none'),
    ascendingLabel: i18n.instant('currencies.sort.ascending'),
    descendingLabel: i18n.instant('currencies.sort.descending'),
    options: [
      { label: i18n.instant('currencies.sort.options.id'), value: 'id' },
      { label: i18n.instant('currencies.sort.options.createdAt'), value: 'created_at' },
      { label: i18n.instant('currencies.sort.options.updatedAt'), value: 'updated_at' },
    ],
  };
}

export function currencyColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<CurrencyListItem>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'currency' as const, id: row.id }),
      key: 'code',
      header: i18n.instant('currencies.columns.code'),
    },
    {
      reference: (row) => ({ type: 'currency' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('currencies.columns.name'),
    },
    {
      key: 'symbol',
      header: i18n.instant('currencies.columns.symbol'),
      cell: (currency) => currency.symbol ?? i18n.instant('currencies.emptyValue'),
    },
    {
      key: 'exchange_rate',
      header: i18n.instant('currencies.columns.exchangeRate'),
      align: 'end',
      cell: (currency) => currency.exchange_rate ?? i18n.instant('currencies.emptyValue'),
    },
    { key: 'is_active', header: i18n.instant('currencies.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('currencies.columns.createdAt'),
      cell: (currency) => formatBackendUtcDateTime(currency.created_at, locale),
    },
    { key: 'actions', header: i18n.instant('currencies.columns.actions') },
  ];
}

export function currencyFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    currencyStatusFilter(i18n),
    {
      kind: 'text',
      key: 'code',
      label: i18n.instant('currencies.filters.code'),
      placeholder: i18n.instant('currencies.filters.codePlaceholder'),
      dir: 'ltr',
    },
  ];
}
