import { I18nService } from '@core/i18n/i18n.service';
import { User } from '@domain/models/user.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { UserStatusLabels } from '../../user-status-labels';

export const USER_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/**
 * List and detail rows are field-identical (`BaseUserResource`), so the table
 * can show everything — but it stays a thin projection: `verified_at`,
 * sign-in history, and locale/preference fields belong to the detail screen.
 */
export function userColumns(
  i18n: I18nService,
  locale: string,
  activeLabels: UserStatusLabels,
  blockedLabels: UserStatusLabels,
): readonly DataTableColumn<User>[] {
  return [
    { key: 'id', header: i18n.instant('users.list.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'user' as const, id: row.id }),
      key: 'identity',
      header: i18n.instant('users.list.columns.identity'),
    },
    { key: 'email', header: i18n.instant('users.list.columns.email') },
    { key: 'phone', header: i18n.instant('users.list.columns.phone') },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant',
      header: i18n.instant('users.list.columns.tenant'),
      cell: (user) => user.tenant?.name ?? '',
    },
    {
      key: 'is_active',
      header: i18n.instant('users.list.columns.active'),
      cell: (user) => activeLabels[user.is_active],
    },
    {
      key: 'blocked',
      header: i18n.instant('users.list.columns.blocked'),
      cell: (user) => blockedLabels[user.blocked],
    },
    {
      key: 'created_at',
      header: i18n.instant('users.list.columns.createdAt'),
      cell: (user) => formatBackendUtcDateTime(user.created_at, locale),
    },
    { key: 'actions', header: i18n.instant('users.list.actions') },
  ];
}
