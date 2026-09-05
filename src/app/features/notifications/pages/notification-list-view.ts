import { I18nService } from '@core/i18n/i18n.service';
import { NotificationTypeValues } from '@domain/enums/notification-type';
import { NotificationUserTypeValues } from '@domain/enums/notification-user-type';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import {
  isBroadcast,
  notificationStatusLabels,
  notificationTypeLabels,
  notificationTypeValue,
  notificationUserTypeLabels,
} from '../notification-display.util';
import { AdminNotification } from '../models/notification.model';

export {
  isBroadcast,
  isResendable,
  notificationChannelLabels,
  notificationStatusLabels,
  notificationStatusVariant,
  notificationTargetLabels,
  notificationTypeLabels,
  notificationUserTypeLabels,
} from '../notification-display.util';

/**
 * Columns for the platform inbox.
 *
 * No `channel` column: the controller pins the list to `channel = 'database'`,
 * so the value is a constant and a column of identical cells would only take
 * space away from the message.
 *
 * `recipients_count` is **not** a column — LIM-OPEN-1: the resource reads
 * `recipients_count` while the query counts `users_count`, so a broadcast
 * usually reports 0. It appears once, on the detail Overview, next to an
 * explicit caveat.
 */
export function notificationColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<AdminNotification>[] {
  const dash = i18n.instant('notifications.emptyValue');
  const typeLabels = notificationTypeLabels(i18n);
  const userTypeLabels = notificationUserTypeLabels(i18n);
  const statusLabels = notificationStatusLabels(i18n);

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'title',
      header: i18n.instant('notifications.columns.title'),
      cell: (row) => row.title || dash,
    },
    {
      key: 'type',
      header: i18n.instant('notifications.columns.type'),
      cell: (row) => {
        const value = notificationTypeValue(row);
        return value === null ? dash : (typeLabels[value] ?? String(value));
      },
    },
    {
      key: 'audience',
      header: i18n.instant('notifications.columns.audience'),
      cell: (row) => userTypeLabels[row.user_type] ?? String(row.user_type),
    },
    {
      key: 'status',
      header: i18n.instant('notifications.columns.status'),
      cell: (row) => statusLabels[row.status] ?? String(row.status),
    },
    {
      key: 'read_at',
      header: i18n.instant('notifications.columns.readState'),
      cell: (row) =>
        row.read_at
          ? i18n.instant('notifications.readState.read')
          : i18n.instant('notifications.readState.unread'),
    },
    {
      key: 'scope',
      header: i18n.instant('notifications.columns.scope'),
      cell: (row) =>
        isBroadcast(row)
          ? i18n.instant('notifications.scope.broadcast')
          : i18n.instant('notifications.scope.direct'),
    },
    {
      key: 'created_at',
      header: i18n.instant('notifications.columns.createdAt'),
      cell: (row) =>
        row.created_at ? formatBackendUtcDateTime(row.created_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

/**
 * Every control here maps 1:1 onto a `NotificationFilter` method.
 *
 * Absent on purpose:
 * - **channel** — overwritten server-side with `'database'`; the control could
 *   not change anything.
 * - **userId / topicId** — both are implemented backend-side but neither has an
 *   honest picker on this surface (`user_id` is polymorphic across four models
 *   and there is no notification-topic admin resource), so they stay
 *   URL-and-relationship-scope-only keys rather than becoming a raw id box.
 */
export function notificationFilters(i18n: I18nService): readonly FilterDefinition[] {
  const typeLabels = notificationTypeLabels(i18n);
  const userTypeLabels = notificationUserTypeLabels(i18n);
  const statusLabels = notificationStatusLabels(i18n);

  return [
    {
      key: 'status',
      label: i18n.instant('notifications.filters.status'),
      options: (['pending', 'sent', 'failed'] as const).map((value) => ({
        label: statusLabels[value] ?? value,
        value,
      })),
    },
    {
      key: 'type',
      label: i18n.instant('notifications.filters.type'),
      options: NotificationTypeValues.map((value) => ({
        label: typeLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'userType',
      label: i18n.instant('notifications.filters.audience'),
      options: NotificationUserTypeValues.map((value) => ({
        label: userTypeLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'readAt',
      label: i18n.instant('notifications.filters.readState'),
      // The filter's two sentinels, verbatim: `'null'` → `whereNull('read_at')`,
      // `'not_null'` → `whereNotNull('read_at')`.
      options: [
        { label: i18n.instant('notifications.readState.unread'), value: 'null' },
        { label: i18n.instant('notifications.readState.read'), value: 'not_null' },
      ],
    },
    {
      key: 'isBroadcast',
      label: i18n.instant('notifications.filters.scope'),
      options: [
        { label: i18n.instant('notifications.scope.broadcast'), value: 1 },
        { label: i18n.instant('notifications.scope.direct'), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'createdAtRange',
      label: i18n.instant('notifications.filters.createdAtRange'),
      placeholder: i18n.instant('notifications.filters.createdAtRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
