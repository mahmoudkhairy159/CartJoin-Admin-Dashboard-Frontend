import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { NotificationListQuery } from '../models/notification-filters.model';
import { NOTIFICATION_USER_TYPE_CLASSES } from '../models/notification.model';

/**
 * Only the keys `NotificationFilter` implements, plus `page` and the `per_page`
 * the controller honours.
 *
 * Two deliberate translations happen here and nowhere else:
 *
 * 1. **`userType` int → PHP class name.** The `user_type` column stores a
 *    fully-qualified class name (`NotificationFilter::userType` does a plain
 *    `where`), so the generated int enum the URL carries would never match a
 *    row. `MarkAllAsReadRequest`'s `Rule::in([...::class])` whitelist is the
 *    published spelling of those four values.
 * 2. **`createdAtRange` → `createdAtRange[0]`/`[1]`.** The filter's
 *    `array_keys($range) === [0, 1]` branch is what the shared
 *    `rangeQueryParams` helper produces.
 *
 * `channel` is **never** sent: the controller overwrites it with `'database'`
 * regardless. `sortBy`/`sortDirection` are never sent: nothing reads them.
 */
export function notificationListParams(
  query: NotificationListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    userId: query.userId,
    userType: query.userType ? NOTIFICATION_USER_TYPE_CLASSES[query.userType] : undefined,
    type: query.type,
    status: query.status,
    readAt: query.readAt,
    topicId: query.topicId,
    isBroadcast: query.isBroadcast,
    ...rangeQueryParams('createdAtRange', query.createdAtRange),
  };
}

/**
 * `GET /me/notifications` reads **only** `per_page` (plus the pager's `page`);
 * `myIndex` hardcodes the recipient and the channel and forwards no filters at
 * all, so sending any would be theatre.
 */
export function myNotificationParams(query: {
  page?: number;
  per_page?: number;
}): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
  };
}
