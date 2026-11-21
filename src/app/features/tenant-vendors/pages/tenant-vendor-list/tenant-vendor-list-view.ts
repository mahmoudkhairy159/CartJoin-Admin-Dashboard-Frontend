import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendorListItem } from '@domain/models/tenant-vendor.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';

export const TENANT_VENDOR_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

export function tenantVendorStatusLabels(
  i18n: I18nService,
): Readonly<Record<TenantVendorStatus, string>> {
  return withEnumColors(TenantVendorStatus, {
    [TenantVendorStatus.PENDING]: i18n.instant('tenantVendors.status.pending'),
    [TenantVendorStatus.APPROVED]: i18n.instant('tenantVendors.status.approved'),
    [TenantVendorStatus.SUSPENDED]: i18n.instant('tenantVendors.status.suspended'),
    [TenantVendorStatus.REJECTED]: i18n.instant('tenantVendors.status.rejected'),
  });
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function tenantVendorStatusVariant(
  status: TenantVendorStatus | null | undefined,
): StatusChipVariant {
  switch (status) {
    case TenantVendorStatus.PENDING:
      return 'warning';
    case TenantVendorStatus.APPROVED:
      return 'success';
    case TenantVendorStatus.SUSPENDED:
      return 'danger';
    case TenantVendorStatus.REJECTED:
      return 'danger';
    default:
      return 'neutral';
  }
}

export function tenantVendorColumns(
  i18n: I18nService,
  tenantLookup: TenantLookup,
  options: { includeTenant?: boolean } = {},
): readonly DataTableColumn<TenantVendorListItem>[] {
  const includeTenant = options.includeTenant ?? true;
  return [
    { key: 'id', header: i18n.instant('tenantVendors.list.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    ...(includeTenant
      ? [
          {
            reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
            key: 'tenant',
            header: i18n.instant('tenantVendors.list.columns.tenant'),
            // Embedded `tenant` first; the session-wide lookup covers a
            // `whenLoaded` elision. The vendor cell below has no cached
            // projection and keeps its `#id` fallback.
            cell: (row) =>
              row.tenant?.name ?? tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
          } satisfies DataTableColumn<TenantVendorListItem>,
        ]
      : []),
    {
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      key: 'vendor',
      header: i18n.instant('tenantVendors.list.columns.vendor'),
      cell: (row) => row.vendor?.name ?? `#${row.vendor_id}`,
    },
    { key: 'status', header: i18n.instant('tenantVendors.list.columns.status') },
    {
      key: 'commission_percentage',
      header: i18n.instant('tenantVendors.list.columns.commission'),
      cell: (row) =>
        row.commission_percentage
          ? `${row.commission_percentage}%`
          : i18n.instant('tenantVendors.detail.emptyValue'),
      align: 'end',
    },
    { key: 'created_at', header: i18n.instant('tenantVendors.list.columns.createdAt') },
    { key: 'actions', header: i18n.instant('tenantVendors.list.actions') },
  ];
}
