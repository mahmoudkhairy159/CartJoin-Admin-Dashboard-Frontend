import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { Paginated } from '@core/models/paginated.model';
import {
  AdminNotification,
  MarkAllAsReadPayload,
  MarkAllAsReadResult,
  MyNotification,
  NotificationStatistics,
  ResendNotificationResult,
  SendNotificationPayload,
  SendNotificationResult,
  UpdateNotificationPayload,
} from '../models/notification.model';
import { NotificationListQuery } from '../models/notification-filters.model';
import { myNotificationParams, notificationListParams } from './notification-query.util';

/**
 * `Modules/Notification/routes/admin-api.php` — **twelve** routes, all under
 * `auth:admin-api`, in the order the route file declares them (static segments
 * first so `/{id}` cannot swallow them):
 *
 * ```php
 * GET    notifications/statistics/overview  statistics          notifications.show
 * POST   notifications/mark-all-as-read     markAllAsRead       notifications.update
 * POST   notifications/send-notification    sendNotification    notifications.send
 * GET    notifications                      index               notifications.show
 * GET    notifications/{id}                 show                notifications.show
 * PUT    notifications/{id}                 update              notifications.update
 * DELETE notifications/{id}                 destroy             notifications.destroy
 * POST   notifications/{id}/mark-as-read    markAsRead          notifications.update
 * POST   notifications/{id}/resend          reSendNotification  notifications.resend
 * GET    me/notifications                   myIndex             — (auth only)
 * POST   me/notifications/mark-all-as-read  myMarkAllAsRead     — (auth only)
 * POST   me/notifications/{id}/mark-as-read myMarkAsRead        — (auth only)
 * ```
 *
 * Inherited `CrudApiService` members that correspond to **no** route here —
 * `create`, `listDropdown`, `toggleActive`, every export/import method — must
 * never be called. Only `list`, `show`, `update` and `destroy` map onto real
 * endpoints, and each is wrapped below so callers get the feature's own types.
 *
 * **Two pagination shapes, one client.** `index` returns
 * `data.data[] + data.pagination` (`Admin\NotificationCollection`, plus an extra
 * `has_more_pages` key the normalizer ignores) while `myIndex` returns
 * `data.items[] + data.pagination` (`Shared\NotificationCollection`). `ApiClient`
 * already normalizes both to `Paginated<T>`; the spec asserts each against its
 * own fixture so a regression in either branch is caught.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsApiService extends CrudApiService<AdminNotification> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'notifications');
  }

  // --- Platform inbox (permission-gated) ---

  /**
   * `GET /notifications`. The result is **always** `channel = 'database'`: the
   * controller forces it, so this list is the in-app message log and never a
   * browsable history of email/SMS/FCM delivery.
   */
  listRecords(
    query: NotificationListQuery = {},
  ): Observable<Paginated<AdminNotification> | undefined> {
    return this.list(notificationListParams(query));
  }

  /** `GET /notifications/statistics/overview` — flat, non-paginated. */
  statistics(): Observable<NotificationStatistics | undefined> {
    return this.api.get<NotificationStatistics>(`${this.resourcePath}/statistics/overview`);
  }

  showForEdit(id: number): Observable<AdminNotification | undefined> {
    return this.api.get<AdminNotification>(`${this.resourcePath}/${id}`, {
      params: toQueryParams({ include_data: 1 }),
    });
  }

  /**
   * `PUT /notifications/{id}`.
   *
   * Unlike almost every other resource on this guard, a missing id answers
   * **400** (`updated-failed`), not 404 — the controller null-checks the service
   * result instead of aborting. Callers must tolerate both.
   */
  updateRecord(
    id: number,
    payload: UpdateNotificationPayload,
    options: { context?: HttpContext } = {},
  ): Observable<AdminNotification | undefined> {
    return this.api.put<AdminNotification>(`${this.resourcePath}/${id}`, payload, options);
  }

  /** `DELETE /notifications/{id}` — again **400**, not 404, for a missing id. */
  destroyRecord(id: number): Observable<void | undefined> {
    return this.destroy(id);
  }

  /** `POST /notifications/{id}/mark-as-read` → the updated resource. */
  markAsRead(id: number): Observable<AdminNotification | undefined> {
    return this.api.post<AdminNotification>(`${this.resourcePath}/${id}/mark-as-read`);
  }

  /**
   * `POST /notifications/{id}/resend`.
   *
   * Only `failed` / `pending` rows are resendable. A wrong status raises inside
   * the service and the controller answers **422 with `$e->getMessage()`
   * verbatim** — a raw, already-actionable English sentence with no `errors`
   * map and no translation key. Render it as-is; never parse it, never try to
   * map it onto a form control.
   *
   * `locale` is the sole optional body key (no FormRequest exists).
   */
  resend(id: number, locale?: string): Observable<ResendNotificationResult | undefined> {
    return this.api.post<ResendNotificationResult>(
      `${this.resourcePath}/${id}/resend`,
      locale ? { locale } : {},
    );
  }

  /**
   * `POST /notifications/mark-all-as-read` — marks one **recipient's** inbox,
   * not the whole platform. `user_id` is required and `user_type` is a
   * whitelisted class name (see `NOTIFICATION_USER_TYPE_CLASSES`).
   */
  markAllAsReadFor(payload: MarkAllAsReadPayload): Observable<MarkAllAsReadResult | undefined> {
    return this.api.post<MarkAllAsReadResult>(`${this.resourcePath}/mark-all-as-read`, payload);
  }

  /**
   * `POST /notifications/send-notification` — the broadcast composer.
   *
   * Failure modes worth naming: an audience that resolves to nobody is a
   * **404** carrying `errors.user_type`; an unknown id inside `user_ids` is also
   * a 404 (with `errors.user_id`); a `user_type` outside 1-4 is a 400 from the
   * `InvalidArgumentException` arm (or a 422 if it fails validation first).
   */
  send(
    payload: SendNotificationPayload,
    options: { context?: HttpContext } = {},
  ): Observable<SendNotificationResult | undefined> {
    return this.api.post<SendNotificationResult>(
      `${this.resourcePath}/send-notification`,
      payload,
      options,
    );
  }

  // --- The authenticated admin's own inbox (auth only, no permission) ---

  /**
   * `GET /me/notifications`.
   *
   * `background` opts the request out of the global loading bar via
   * `SKIP_GLOBAL_LOADING`, which is what makes a poll invisible: without it,
   * every tick would flash the top progress bar over whatever the operator was
   * reading.
   */
  listMine(
    query: { page?: number; per_page?: number } = {},
    options: { background?: boolean } = {},
  ): Observable<Paginated<MyNotification> | undefined> {
    return this.api.get<Paginated<MyNotification>>('me/notifications', {
      params: toQueryParams(myNotificationParams(query)),
      context: options.background ? backgroundContext() : undefined,
    });
  }

  /** `POST /me/notifications/{id}/mark-as-read` — 404 when the row is not the caller's. */
  markMineAsRead(id: number): Observable<void | undefined> {
    return this.api.post<void>(`me/notifications/${id}/mark-as-read`);
  }

  /** `POST /me/notifications/mark-all-as-read` → `{ count }`. */
  markAllMineAsRead(): Observable<MarkAllAsReadResult | undefined> {
    return this.api.post<MarkAllAsReadResult>('me/notifications/mark-all-as-read');
  }
}

function backgroundContext(): HttpContext {
  return new HttpContext().set(SKIP_GLOBAL_LOADING, true);
}
