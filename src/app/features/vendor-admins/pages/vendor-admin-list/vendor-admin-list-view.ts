import { I18nService } from '@core/i18n/i18n.service';
import { VendorAdminListItem } from '@domain/models/vendor-admin.model';
import { vendorRoleLabel } from '@features/vendor-roles/vendor-role-label';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

export const VENDOR_ADMIN_SORTABLE_COLUMNS: readonly string[] = [];

export type VendorAdminStatusLabels = Readonly<Record<0 | 1, string>>;

export function vendorAdminActiveLabels(i18n: I18nService): VendorAdminStatusLabels {
  return {
    0: i18n.instant('vendorAdmins.status.inactive'),
    1: i18n.instant('vendorAdmins.status.active'),
  };
}

/** Thin-list projection: timestamps and profile/address stay absent. */
export function vendorAdminColumns(
  i18n: I18nService,
  activeLabels: VendorAdminStatusLabels,
  options: { includeVendor?: boolean } = {},
): readonly DataTableColumn<VendorAdminListItem>[] {
  const columns: DataTableColumn<VendorAdminListItem>[] = [
    { key: 'id', header: i18n.instant('vendorAdmins.list.columns.id'), align: 'end' },
    { key: 'identity', header: i18n.instant('vendorAdmins.list.columns.identity') },
    { key: 'email', header: i18n.instant('vendorAdmins.list.columns.email') },
    {
      key: 'role',
      header: i18n.instant('vendorAdmins.list.columns.role'),
      cell: (admin) =>
        admin.role
          ? vendorRoleLabel(admin.role, i18n)
          : i18n.instant('vendorAdmins.detail.emptyValue'),
    },
    {
      key: 'is_active',
      header: i18n.instant('vendorAdmins.list.columns.active'),
      cell: (admin) => activeLabels[admin.is_active],
    },
    {
      key: 'is_owner',
      header: i18n.instant('vendorAdmins.list.columns.owner'),
      cell: (admin) =>
        admin.is_owner === 1
          ? i18n.instant('vendorAdmins.status.owner')
          : i18n.instant('vendorAdmins.status.staff'),
    },
    { key: 'actions', header: i18n.instant('vendorAdmins.list.actions') },
  ];

  if (options.includeVendor !== false) {
    columns.splice(4, 0, {
      key: 'vendor',
      header: i18n.instant('vendorAdmins.list.columns.vendor'),
      cell: (admin) => admin.vendor?.name ?? i18n.instant('vendorAdmins.detail.emptyValue'),
    });
  }

  return columns;
}
