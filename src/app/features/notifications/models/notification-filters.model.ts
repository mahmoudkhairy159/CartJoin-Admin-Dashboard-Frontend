import { NotificationType, NotificationTypeValues } from '@domain/enums/notification-type';
import {
  NotificationUserType,
  NotificationUserTypeValues,
} from '@domain/enums/notification-user-type';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { NOTIFICATION_READ_STATES, NotificationReadState } from './notification.model';

/**
 * `Modules/Notification/App/Filters/NotificationFilter.php` — the complete set
 * of public methods, and therefore the complete set of legal keys:
 * `search`, `userId`, `userType`, `type`, `channel`, `status`, `readAt`,
 * `topicId`, `createdAtRange`, `isBroadcast`.
 *
 * Two of those ten are deliberately **not** modelled here:
 *
 * - **`channel`** — `Admin\NotificationController::index` merges
 *   `['channel' => 'database']` *over* the request, so any value a caller sends
 *   is discarded. A control for it would be a dead input.
 * - **`status`** *is* modelled, but only as the three real states; it is
 *   `whereIn`-capable server-side and we send a single scalar.
 *
 * `userType` is an int in the URL for readability and is translated to the
 * backend's fully-qualified class name at the wire edge — see
 * `NOTIFICATION_USER_TYPE_CLASSES` and `notificationListParams`.
 */
export interface NotificationFilters {
  userId: number;
  userType: NotificationUserType;
  type: NotificationType;
  status: 'pending' | 'sent' | 'failed';
  readAt: NotificationReadState;
  topicId: number;
  isBroadcast: 0 | 1;
  createdAtRange: readonly [string, string];
}

export const NOTIFICATION_FILTER_SPEC: FilterSpec<NotificationFilters> = {
  userId: positiveIntegerQueryValue,
  // Int-backed generated enum: a URL hands the value back as a string, so it
  // must be coerced before the membership test (see `intEnumQueryValue`).
  userType: intEnumQueryValue(NotificationUserTypeValues),
  // String-backed generated enum (C3) — compared as-is.
  type: enumQueryValue(NotificationTypeValues),
  status: enumQueryValue(['pending', 'sent', 'failed'] as const),
  readAt: enumQueryValue(NOTIFICATION_READ_STATES),
  topicId: positiveIntegerQueryValue,
  isBroadcast: zeroOrOneQueryValue,
  // Rendered as a `from,to` text control, exactly like Payments' `dateRange`.
  createdAtRange: twoElementRangeQueryValue,
};

export type NotificationListQuery = ListQuery<NotificationFilters>;

/**
 * **Nothing is sortable.** `NotificationService::listNotifications` reaches the
 * repository's `filter()` path; no `sortBy`/`sortDirection` is read anywhere in
 * the module, so the table declares no sortable columns and the list query
 * never emits sort params.
 */
export const NOTIFICATION_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `per_page` explicitly
 * (`(int) $request->get('per_page', 15)`) on both `index` and `myIndex`, so a
 * page-size selector is honest here.
 */
export const NOTIFICATION_PAGE_SIZE = 15;
export const NOTIFICATION_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];

/** The header bell asks for a short page; the inbox page uses the list default. */
export const NOTIFICATION_BELL_PAGE_SIZE = 10;
