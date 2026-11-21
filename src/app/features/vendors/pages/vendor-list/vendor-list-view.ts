import { I18nService } from '@core/i18n/i18n.service';
import { VendorListItem } from '@domain/models/vendor.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export type VendorStatusLabels = Readonly<Record<0 | 1, string>>;

export function vendorActiveLabels(i18n: I18nService): VendorStatusLabels {
  return {
    0: i18n.instant('vendors.status.inactive'),
    1: i18n.instant('vendors.status.active'),
  };
}

/**
 * `updated_at` is deliberately absent: `indexSelected()` never selects the
 * column, so it comes back `null` on every list row (vendors.md Constraint 5).
 */
export function buildVendorColumns(
  i18n: I18nService,
  locale: string,
  activeLabels: VendorStatusLabels,
): readonly DataTableColumn<VendorListItem>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'vendor' as const, id: row.id }),
      key: 'identity',
      header: i18n.instant('vendors.list.columns.identity'),
    },
    { key: 'email', header: i18n.instant('vendors.list.columns.email') },
    {
      key: 'phone',
      header: i18n.instant('vendors.list.columns.phone'),
      cell: (vendor) => vendor.phone ?? i18n.instant('vendors.detail.emptyValue'),
    },
    {
      key: 'is_active',
      header: i18n.instant('vendors.list.columns.active'),
      cell: (vendor) => activeLabels[vendor.is_active],
    },
    {
      key: 'created_at',
      header: i18n.instant('vendors.list.columns.createdAt'),
      cell: (vendor) => formatBackendUtcDateTime(vendor.created_at, locale),
    },
    { key: 'actions', header: i18n.instant('vendors.list.actions') },
  ];
}

export function buildVendorFilterDefinitions(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'isActive',
      label: i18n.instant('vendors.filters.active'),
      options: [
        { label: i18n.instant('vendors.status.active'), value: 1 },
        { label: i18n.instant('vendors.status.inactive'), value: 0 },
      ],
    },
  ];
}
