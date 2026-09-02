import { I18nService } from '@core/i18n/i18n.service';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

export const VENDOR_ROLE_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

export function vendorRoleColumns(
  i18n: I18nService,
): readonly DataTableColumn<VendorRoleListItem>[] {
  return [
    { key: 'id', header: i18n.instant('vendorRoles.list.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'vendor-role' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('vendorRoles.list.columns.name'),
    },
    {
      key: 'description',
      header: i18n.instant('vendorRoles.list.columns.description'),
      cell: (role) => role.description ?? i18n.instant('vendorRoles.list.noDescription'),
    },
    {
      key: 'permissionType',
      header: i18n.instant('vendorRoles.list.columns.permissionType'),
    },
    {
      key: 'admins_count',
      header: i18n.instant('vendorRoles.list.columns.adminsCount'),
      cell: (role) => role.admins_count ?? i18n.instant('vendorRoles.detail.emptyValue'),
      align: 'end',
    },
    { key: 'actions', header: i18n.instant('vendorRoles.list.actions') },
  ];
}
