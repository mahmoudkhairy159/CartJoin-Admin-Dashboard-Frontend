import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { Paginated } from '@core/models/paginated.model';
import { NotificationTarget } from '@domain/enums/notification-target';
import { NotificationType } from '@domain/enums/notification-type';
import { NotificationUserType } from '@domain/enums/notification-user-type';
import { apiUrl } from '../../../../testing/api-url';
import { AdminNotification, MyNotification } from '../models/notification.model';
import { NotificationsApiService } from './notifications-api.service';

describe('NotificationsApiService', () => {
  let service: NotificationsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(NotificationsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  // --- Paths and verbs: all twelve routes ---

  it('lists on /notifications defaulting to page 1 and the server default per_page', () => {
    service.listRecords().subscribe();
    const request = http.expectOne(apiUrl('/notifications?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(adminPageEnvelope([]));
  });

  it('shows on GET /notifications/{id}', () => {
    let result: AdminNotification | undefined;
    service.show(9001).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/notifications/9001'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: adminRow() });

    expect(result?.id).toBe(9001);
  });

  it('requests extra data only when opening the edit form', () => {
    let result: AdminNotification | undefined;
    service.showForEdit(9001).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/notifications/9001?include_data=1'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: { ...adminRow(), data: { reference: '0012', flags: [true, null] } },
    });

    expect(result?.data).toEqual({ reference: '0012', flags: [true, null] });
  });

  it('updates with PUT /notifications/{id}', () => {
    service.updateRecord(9001, { status: 'sent', channel: 'database' }).subscribe();

    const request = http.expectOne(apiUrl('/notifications/9001'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ status: 'sent', channel: 'database' });
    request.flush({ success: true, statusCode: 200, data: adminRow() });
  });

  it('destroys with DELETE /notifications/{id}', () => {
    service.destroyRecord(9001).subscribe();

    const request = http.expectOne(apiUrl('/notifications/9001'));
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, statusCode: 200, data: null });
  });

  it('marks one as read with POST /notifications/{id}/mark-as-read', () => {
    service.markAsRead(9001).subscribe();

    const request = http.expectOne(apiUrl('/notifications/9001/mark-as-read'));
    expect(request.request.method).toBe('POST');
    request.flush({ success: true, statusCode: 200, data: adminRow() });
  });

  it('marks a recipient inbox with POST /notifications/mark-all-as-read', () => {
    service
      .markAllAsReadFor({ user_id: 12, user_type: 'Modules\\User\\App\\Models\\User' })
      .subscribe();

    const request = http.expectOne(apiUrl('/notifications/mark-all-as-read'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      user_id: 12,
      user_type: 'Modules\\User\\App\\Models\\User',
    });
    request.flush({ success: true, statusCode: 200, data: { count: 4 } });
  });

  it('reads flat statistics from GET /notifications/statistics/overview', () => {
    let result: { total: number; unread: number } | undefined;
    service.statistics().subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/notifications/statistics/overview'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: { total: 40, sent: 30, pending: 6, failed: 4, read: 12, unread: 28 },
    });

    expect(result?.total).toBe(40);
    expect(result?.unread).toBe(28);
  });

  it('posts an operational campaign with the retry key and reads the queued receipt', async () => {
    const payload = {
      user_type: NotificationUserType.CUSTOMER,
      audience_mode: 'all',
      purpose: 'operational',
      type: NotificationType.SYSTEM_ANNOUNCEMENT,
      channels: ['database'],
      title: 'Maintenance',
      message: 'Tonight at 22:00 UTC',
    } as const;
    const result = firstValueFrom(
      service.send(payload, { headers: { 'Idempotency-Key': 'announcement-101' } }),
    );

    const request = http.expectOne(apiUrl('/notifications/send-notification'));
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('announcement-101');
    expect(request.request.body).toEqual(payload);
    const queued = {
      ...payload,
      id: 101,
      status: 'scheduled',
      recipients_count: 0,
      notification_id: null,
    };
    request.flush(
      { success: true, statusCode: 202, data: queued },
      { status: 202, statusText: 'Accepted' },
    );
    expect(await result).toEqual(queued);
  });

  it('resends with POST /notifications/{id}/resend, carrying locale only when given', () => {
    service.resend(9001).subscribe();
    const bare = http.expectOne(apiUrl('/notifications/9001/resend'));
    expect(bare.request.method).toBe('POST');
    expect(bare.request.body).toEqual({});
    bare.flush({ success: true, statusCode: 200, data: {} });

    service.resend(9001, 'ar').subscribe();
    const localized = http.expectOne(apiUrl('/notifications/9001/resend'));
    expect(localized.request.body).toEqual({ locale: 'ar' });
    localized.flush({ success: true, statusCode: 200, data: {} });
  });

  it('reads the own inbox from GET /me/notifications', () => {
    service.listMine().subscribe();
    const request = http.expectOne(apiUrl('/me/notifications?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(myPageEnvelope([]));
  });

  it('marks own rows read on the /me routes', () => {
    service.markMineAsRead(7).subscribe();
    const one = http.expectOne(apiUrl('/me/notifications/7/mark-as-read'));
    expect(one.request.method).toBe('POST');
    one.flush({ success: true, statusCode: 200, data: [] });

    service.markAllMineAsRead().subscribe();
    const all = http.expectOne(apiUrl('/me/notifications/mark-all-as-read'));
    expect(all.request.method).toBe('POST');
    all.flush({ success: true, statusCode: 200, data: { count: 2 } });
  });

  // --- Query serialization ---

  it('serializes every NotificationFilter key, mapping userType to its PHP class', () => {
    service
      .listRecords({
        page: 3,
        per_page: 25,
        search: 'payment',
        userId: 12,
        userType: NotificationUserType.TENANT_ADMIN,
        type: NotificationType.PAYMENT_FAILED,
        status: 'failed',
        readAt: 'null',
        topicId: 5,
        isBroadcast: 1,
        createdAtRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/notifications'));
    const params = request.request.params;
    expect(params.get('page')).toBe('3');
    expect(params.get('per_page')).toBe('25');
    expect(params.get('search')).toBe('payment');
    expect(params.get('userId')).toBe('12');
    // The `user_type` column stores a fully-qualified class name, so the int
    // enum the URL carries must be translated before it reaches the filter.
    expect(params.get('userType')).toBe('Modules\\TenantAdmin\\App\\Models\\TenantAdmin');
    expect(params.get('type')).toBe('payment_failed');
    expect(params.get('status')).toBe('failed');
    expect(params.get('readAt')).toBe('null');
    expect(params.get('topicId')).toBe('5');
    expect(params.get('isBroadcast')).toBe('1');
    expect(params.get('createdAtRange[0]')).toBe('2026-08-01');
    expect(params.get('createdAtRange[1]')).toBe('2026-08-31');

    request.flush(adminPageEnvelope([]));
  });

  /** The controller overwrites `channel` with `database`; sending it would be theatre. */
  it('never sends a channel filter or sort params', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/notifications'));
    expect(request.request.params.has('channel')).toBe(false);
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(adminPageEnvelope([]));
  });

  it('sends only paging on /me/notifications — myIndex forwards no filters', () => {
    service.listMine({ page: 2, per_page: 10 }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/me/notifications'));
    expect(request.request.params.keys().sort()).toEqual(['page', 'per_page']);
    request.flush(myPageEnvelope([]));
  });

  // --- The two pagination shapes ---

  it('normalizes the admin collection, which paginates as data[]', () => {
    let result: Paginated<AdminNotification> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/notifications'))
      .flush(adminPageEnvelope([adminRow()]));

    expect(result?.items).toHaveLength(1);
    expect(result?.items[0]?.id).toBe(9001);
    expect(result?.pagination.total).toBe(1);
    expect(result?.pagination.per_page).toBe(15);
  });

  it('normalizes the shared /me collection, which paginates as items[]', () => {
    let result: Paginated<MyNotification> | undefined;
    service.listMine().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/me/notifications'))
      .flush(myPageEnvelope([myRow()]));

    expect(result?.items).toHaveLength(1);
    expect(result?.items[0]?.id).toBe(7);
    expect(result?.items[0]?.is_read).toBe(false);
    expect(result?.pagination.total).toBe(1);
  });

  // --- Cross-cutting rules ---

  it('never attaches X-Tenant-ID on any notification route', () => {
    service.listRecords().subscribe();
    const list = http.expectOne((candidate) => candidate.url === apiUrl('/notifications'));
    expect(list.request.headers.has('X-Tenant-ID')).toBe(false);
    list.flush(adminPageEnvelope([]));

    service.listMine().subscribe();
    const mine = http.expectOne((candidate) => candidate.url === apiUrl('/me/notifications'));
    expect(mine.request.headers.has('X-Tenant-ID')).toBe(false);
    mine.flush(myPageEnvelope([]));

    service
      .send(
        {
          user_type: NotificationUserType.ADMIN,
          audience_mode: 'selected',
          user_ids: [11],
          purpose: 'operational',
          title: 'Maintenance',
          message: 'Tonight',
          channels: ['database'],
        },
        { headers: { 'Idempotency-Key': 'maintenance-11' } },
      )
      .subscribe();
    const send = http.expectOne(apiUrl('/notifications/send-notification'));
    expect(send.request.headers.has('X-Tenant-ID')).toBe(false);
    send.flush({
      success: true,
      statusCode: 202,
      data: { id: 3, status: 'scheduled', recipients_count: 0 },
    });
  });

  /**
   * A background poll must not flash the global loading bar; a foreground read
   * of the same endpoint must.
   */
  it('opts a background inbox poll out of the global loading bar', () => {
    service.listMine({}, { background: true }).subscribe();
    const background = http.expectOne((candidate) => candidate.url === apiUrl('/me/notifications'));
    expect(background.request.context.get(SKIP_GLOBAL_LOADING)).toBe(true);
    background.flush(myPageEnvelope([]));

    service.listMine().subscribe();
    const foreground = http.expectOne((candidate) => candidate.url === apiUrl('/me/notifications'));
    expect(foreground.request.context.get(SKIP_GLOBAL_LOADING)).toBe(false);
    foreground.flush(myPageEnvelope([]));
  });

  /**
   * `reSendNotification` catches every exception and answers 422 with
   * `$e->getMessage()` — a raw sentence, no `errors` map, no translation key.
   * The service must surface it untouched.
   */
  it('surfaces a refused resend as a raw 422 message, unparsed', async () => {
    const result = firstValueFrom(service.resend(9001));

    http.expectOne(apiUrl('/notifications/9001/resend')).flush(
      {
        success: false,
        statusCode: 422,
        // Not a translation key and not a field map — the literal sentence the
        // service threw, echoed by the controller's catch-all.
        message: 'Only failed or pending notifications can be resent.',
        errors: [],
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );

    await expect(result).rejects.toMatchObject({
      status: 422,
      error: { message: 'Only failed or pending notifications can be resent.' },
    });
  });

  /**
   * Unlike the rest of the guard, `update` and `destroy` null-check the service
   * result and answer **400** for an id that does not exist.
   */
  it('reports the 400 that update and destroy return for a missing id', async () => {
    const updateResult = firstValueFrom(service.updateRecord(4242, { status: 'sent' }));

    http
      .expectOne(apiUrl('/notifications/4242'))
      .flush(
        { success: false, statusCode: 400, message: 'Notification update failed.' },
        { status: 400, statusText: 'Bad Request' },
      );

    await expect(updateResult).rejects.toMatchObject({ status: 400 });

    const destroyResult = firstValueFrom(service.destroyRecord(4242));

    http
      .expectOne(apiUrl('/notifications/4242'))
      .flush(
        { success: false, statusCode: 400, message: 'Notification delete failed.' },
        { status: 400, statusText: 'Bad Request' },
      );

    await expect(destroyResult).rejects.toMatchObject({ status: 400 });
  });
});

/** `Admin\NotificationCollection` — `data[]` + `pagination` (+ `has_more_pages`). */
function adminPageEnvelope(items: readonly AdminNotification[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 15,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
        has_more_pages: false,
      },
    },
  };
}

/** `Shared\NotificationCollection` — `items[]` + `pagination`. */
function myPageEnvelope(items: readonly MyNotification[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      items,
      pagination: {
        current_page: 1,
        per_page: 15,
        total: items.length,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

function adminRow(): AdminNotification {
  return {
    id: 9001,
    title: 'Payment failed',
    message: 'A payment could not be captured.',
    // `label` is the backend's `NotificationType::label(): int` — meaningless
    // for display, and never read by the frontend.
    type: { value: NotificationType.PAYMENT_FAILED, label: 9 },
    channel: 'database',
    status: 'failed',
    read_at: null,
    sent_at: null,
    created_at: '2026-08-01T10:03:58+00:00',
    updated_at: '2026-08-01T10:03:58+00:00',
    is_broadcast: 0,
    target: NotificationTarget.SPECIFIC_ADMINS,
    target_label: 'notification::app.targets.specific-admins',
    user_type: NotificationUserType.ADMIN,
  };
}

function myRow(): MyNotification {
  return {
    id: 7,
    title: 'Welcome aboard',
    message: 'Your operator account is ready.',
    type: NotificationType.SYSTEM_ANNOUNCEMENT,
    channel: 'database',
    status: 'sent',
    data: { url: '/dashboard' },
    is_read: false,
    read_at: null,
    sent_at: '2026-08-01T10:03:58+00:00',
    created_at: '2026-08-01T10:03:58+00:00',
  };
}
