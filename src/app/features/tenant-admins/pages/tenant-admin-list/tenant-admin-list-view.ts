import { I18nService } from '@core/i18n/i18n.service';
import { TenantAdminListItem } from '@domain/models/tenant-admin.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

export const TENANT_ADMIN_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

export type TenantAdminStatusLabels = Readonly<Record<0 | 1, string>>;

export function tenantAdminActiveLabels(i18n: I18nService): TenantAdminStatusLabels {
  return {
    0: i18n.instant('tenantAdmins.status.inactive'),
    1: i18n.instant('tenantAdmins.status.active'),
  };
}

export function tenantAdminBlockedLabels(i18n: I18nService): TenantAdminStatusLabels {
  return {
    0: i18n.instant('tenantAdmins.status.notBlocked'),
    1: i18n.instant('tenantAdmins.status.blocked'),
  };
}

/** Thin-list projection: detail-only phone, username, history and timestamps stay absent. */
export function tenantAdminColumns(
  i18n: I18nService,
  activeLabels: TenantAdminStatusLabels,
  blockedLabels: TenantAdminStatusLabels,
  options: { includeTenant?: boolean } = {},
): readonly DataTableColumn<TenantAdminListItem>[] {
  const columns: DataTableColumn<TenantAdminListItem>[] = [
    { key: 'id', header: i18n.instant('tenantAdmins.list.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'tenant-admin' as const, id: row.id }),
      key: 'identity',
      header: i18n.instant('tenantAdmins.list.columns.identity'),
    },
    { key: 'email', header: i18n.instant('tenantAdmins.list.columns.email') },
    {
      reference: (row) => ({ type: 'tenant-role' as const, id: row.role?.id }),
      key: 'role',
      header: i18n.instant('tenantAdmins.list.columns.role'),
      cell: (admin) => admin.role.name,
    },
    {
      key: 'is_active',
      header: i18n.instant('tenantAdmins.list.columns.active'),
      cell: (admin) => activeLabels[admin.is_active],
    },
    {
      key: 'blocked',
      header: i18n.instant('tenantAdmins.list.columns.blocked'),
      cell: (admin) => blockedLabels[admin.blocked],
    },
    { key: 'actions', header: i18n.instant('tenantAdmins.list.actions') },
  ];

  if (options.includeTenant !== false) {
    columns.splice(5, 0, {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant',
      header: i18n.instant('tenantAdmins.list.columns.tenant'),
      cell: (admin) => admin.tenant.name,
    });
  }

  return columns;
}
