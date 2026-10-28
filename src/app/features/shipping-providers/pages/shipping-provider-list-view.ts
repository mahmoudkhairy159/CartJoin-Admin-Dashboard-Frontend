import { I18nService } from '@core/i18n/i18n.service';
import { ShippingProvider } from '@domain/models/shipping-provider.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { shippingProviderBooleanLabels } from '../shipping-provider-display.util';

export {
  shippingProviderBooleanLabels,
  shippingProviderCapabilityVariant,
  shippingProviderStatusLabels,
} from '../shipping-provider-display.util';

export function shippingProviderSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('shippingProviders.sort.field'),
    directionLabel: i18n.instant('shippingProviders.sort.direction'),
    noneLabel: i18n.instant('shippingProviders.sort.none'),
    ascendingLabel: i18n.instant('shippingProviders.sort.ascending'),
    descendingLabel: i18n.instant('shippingProviders.sort.descending'),
    options: [
      { label: i18n.instant('shippingProviders.sort.options.id'), value: 'id' },
      { label: i18n.instant('shippingProviders.sort.options.createdAt'), value: 'created_at' },
      { label: i18n.instant('shippingProviders.sort.options.updatedAt'), value: 'updated_at' },
    ],
  };
}

export function shippingProviderColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<ShippingProvider>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'shipping-provider' as const, id: row.id }),
      key: 'code',
      header: i18n.instant('shippingProviders.columns.code'),
    },
    {
      reference: (row) => ({ type: 'shipping-provider' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('shippingProviders.columns.name'),
    },
    { key: 'status', header: i18n.instant('shippingProviders.columns.status') },
    {
      key: 'supports_labels',
      header: i18n.instant('shippingProviders.columns.supportsLabels'),
    },
    {
      key: 'supports_tracking',
      header: i18n.instant('shippingProviders.columns.supportsTracking'),
    },
    {
      key: 'created_at',
      header: i18n.instant('shippingProviders.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale),
    },
    { key: 'actions', header: i18n.instant('shippingProviders.columns.actions') },
  ];
}

/**
 * No status filter: `ShippingProviderFilter::status` is not in
 * `ShippingProviderController::indexFilters()`'s whitelist (SHIPPROV-OPEN-4) —
 * rendering one would be a dead control (CLAUDE.md: never advertise a control
 * an endpoint lacks). `supportsLabels`/`supportsTracking` and `dateRange` are
 * the only real filter keys beyond `search`.
 */
export function shippingProviderFilters(i18n: I18nService): readonly FilterDefinition[] {
  const booleanLabels = shippingProviderBooleanLabels(i18n);

  return [
    {
      key: 'supportsLabels',
      label: i18n.instant('shippingProviders.filters.supportsLabels'),
      options: [
        { label: booleanLabels[1] ?? String(1), value: 1 },
        { label: booleanLabels[0] ?? String(0), value: 0 },
      ],
    },
    {
      key: 'supportsTracking',
      label: i18n.instant('shippingProviders.filters.supportsTracking'),
      options: [
        { label: booleanLabels[1] ?? String(1), value: 1 },
        { label: booleanLabels[0] ?? String(0), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('shippingProviders.filters.dateRange'),
      placeholder: i18n.instant('shippingProviders.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
