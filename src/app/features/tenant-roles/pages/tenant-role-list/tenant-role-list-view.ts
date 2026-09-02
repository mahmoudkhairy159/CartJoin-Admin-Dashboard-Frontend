import { I18nService } from '@core/i18n/i18n.service';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

/** The backend filter accepts only these real columns (R-201). */
export const TENANT_ROLE_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** Tagus table projection. Tenant ownership belongs to the page scope, never a row. */
export function tenantRoleColumns(
  i18n: I18nService,
): readonly DataTableColumn<TenantRoleListItem>[] {
  return [
    { key: 'id', header: i18n.instant('tenantRoles.list.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant-role' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('tenantRoles.list.columns.name'),
    },
    {
      key: 'description',
      header: i18n.instant('tenantRoles.list.columns.description'),
      cell: (role) => role.description ?? i18n.instant('tenantRoles.list.noDescription'),
    },
    {
      key: 'permissionType',
      header: i18n.instant('tenantRoles.list.columns.permissionType'),
    },
    {
      key: 'admins_count',
      header: i18n.instant('tenantRoles.list.columns.adminsCount'),
      cell: (role) => role.admins_count ?? i18n.instant('tenantRoles.detail.emptyValue'),
      align: 'end',
    },
    { key: 'actions', header: i18n.instant('tenantRoles.list.actions') },
  ];
}
