import { formatDate } from '@angular/common';

import { I18nService } from '@core/i18n/i18n.service';
import { AdministratorListItem } from '@domain/models/admin.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';

export type AdminStatusLabels = Readonly<Record<0 | 1, string>>;

export function adminActiveLabels(i18n: I18nService): AdminStatusLabels {
  return {
    0: i18n.instant('admins.status.inactive'),
    1: i18n.instant('admins.status.active'),
  };
}

export function adminBlockedLabels(i18n: I18nService): AdminStatusLabels {
  return {
    0: i18n.instant('admins.status.notBlocked'),
    1: i18n.instant('admins.status.blocked'),
  };
}

export function buildAdminColumns(
  i18n: I18nService,
  locale: string,
  activeLabels: AdminStatusLabels,
  blockedLabels: AdminStatusLabels,
): readonly DataTableColumn<AdministratorListItem>[] {
  return [
    // Every list leads with the record id: it is what operators quote in
    // support threads and what the URL of the detail page is keyed on.
    { key: 'id', header: i18n.instant('table.columns.id') },
    {
      key: 'identity',
      header: i18n.instant('admins.list.columns.identity'),
      cell: (admin) => `${admin.name} (${admin.username})`,
    },
    { key: 'email', header: i18n.instant('admins.list.columns.email') },
    { key: 'phone', header: i18n.instant('admins.list.columns.phone') },
    {
      key: 'role',
      header: i18n.instant('admins.list.columns.role'),
      cell: (admin) => admin.role.name,
    },
    {
      key: 'is_active',
      header: i18n.instant('admins.list.columns.active'),
      cell: (admin) => activeLabels[admin.is_active],
    },
    {
      key: 'blocked',
      header: i18n.instant('admins.list.columns.blocked'),
      cell: (admin) => blockedLabels[admin.blocked],
    },
    {
      key: 'created_at',
      header: i18n.instant('admins.list.columns.createdAt'),
      cell: (admin) => formatDate(admin.created_at, 'medium', locale),
    },
    { key: 'actions', header: i18n.instant('admins.list.actions') },
  ];
}

export function buildAdminFilterDefinitions(
  i18n: I18nService,
  roleOptions: readonly DropdownOption[],
): readonly FilterDefinition[] {
  return [
    {
      key: 'isActive',
      label: i18n.instant('admins.filters.active'),
      options: [
        { label: i18n.instant('admins.status.active'), value: 1 },
        { label: i18n.instant('admins.status.inactive'), value: 0 },
      ],
    },
    {
      key: 'roleId',
      label: i18n.instant('admins.filters.role'),
      options: roleOptions.map((role) => ({ label: role.name, value: role.id })),
    },
    {
      key: 'blocked',
      label: i18n.instant('admins.filters.blocked'),
      options: [
        { label: i18n.instant('admins.status.blocked'), value: 1 },
        { label: i18n.instant('admins.status.notBlocked'), value: 0 },
      ],
    },
  ];
}
