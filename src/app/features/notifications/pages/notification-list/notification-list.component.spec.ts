import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { NotificationTarget } from '@domain/enums/notification-target';
import { NotificationType } from '@domain/enums/notification-type';
import { NotificationUserType } from '@domain/enums/notification-user-type';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AdminNotification } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { NotificationListComponent } from './notification-list.component';

describe('NotificationListComponent', () => {
  let fixture: ComponentFixture<NotificationListComponent>;
  let api: {
    listRecords: ReturnType<typeof vi.fn>;
    statistics: ReturnType<typeof vi.fn>;
    markAsRead: ReturnType<typeof vi.fn>;
    resend: ReturnType<typeof vi.fn>;
    destroyRecord: ReturnType<typeof vi.fn>;
  };

  async function configure(queryParams: Record<string, string> = { page: '1' }) {
    const queryParamMap = convertToParamMap(queryParams);
    api = {
      listRecords: vi.fn(() => of(page([notificationRow()]))),
      statistics: vi.fn(() =>
        of({ total: 40, sent: 30, pending: 6, failed: 4, read: 12, unread: 28 }),
      ),
      markAsRead: vi.fn(() => of(notificationRow())),
      resend: vi.fn(() => of({})),
      destroyRecord: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [NotificationListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: NotificationsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    signInWith([
      'notifications.show',
      'notifications.update',
      'notifications.destroy',
      'notifications.send',
      'notifications.resend',
    ]);
    fixture = TestBed.createComponent(NotificationListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  it('declares the server-honoured page sizes and no sortable columns', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  it('renders the statistics as KPI cards, not a table', () => {
    const host = fixture.nativeElement as HTMLElement;
    const strip = host.querySelector('[data-testid="notification-statistics"]');
    expect(strip).not.toBeNull();
    expect(strip?.querySelectorAll('app-stat-card').length).toBe(6);
  });

  /** A statistics failure must not cost the operator the table. */
  it('keeps the KPI footprint when statistics fail and still renders the list', async () => {
    TestBed.resetTestingModule();
    await configure();
    api.statistics.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));
    signInWith(['notifications.show']);

    const local = TestBed.createComponent(NotificationListComponent);
    local.detectChanges();
    await local.whenStable();

    const host = local.nativeElement as HTMLElement;
    const strip = host.querySelector('[data-testid="notification-statistics"]');
    expect(strip?.getAttribute('aria-busy')).toBe('false');
    expect(strip?.textContent).toContain('—');
    expect(host.querySelector('app-data-table')).not.toBeNull();
  });

  /**
   * The index is pinned to `channel = database` server-side, so the screen says
   * so instead of implying email/SMS/FCM history is browsable here.
   */
  it('states that the list only covers the in-app channel', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="notification-channel-note"]')).not.toBeNull();
  });

  it('offers no channel filter, because the controller overwrites it', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).not.toContain('channel');
    expect(keys).toEqual(['status', 'type', 'userType', 'readAt', 'isBroadcast', 'createdAtRange']);
  });

  it('shows the broadcast CTA only with notifications.send', async () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="notification-broadcast-cta"]',
      ),
    ).not.toBeNull();

    TestBed.resetTestingModule();
    await configure();
    signInWith(['notifications.show']);
    const local = TestBed.createComponent(NotificationListComponent);
    local.detectChanges();

    expect(
      (local.nativeElement as HTMLElement).querySelector(
        '[data-testid="notification-broadcast-cta"]',
      ),
    ).toBeNull();
  });

  /**
   * The controller refuses anything but `failed`/`pending`, so the action is
   * hidden rather than offered-and-rejected.
   */
  it('only treats failed and pending rows as resendable', () => {
    expect(fixture.componentInstance.canResend('failed')).toBe(true);
    expect(fixture.componentInstance.canResend('pending')).toBe(true);
    expect(fixture.componentInstance.canResend('sent')).toBe(false);
  });

  it('renders a refused resend message verbatim, without parsing it', async () => {
    const message = 'Only failed or pending notifications can be resent.';
    api.resend.mockReturnValue(throwError(() => ({ statusCode: 422, message })));

    fixture.componentInstance.resend(notificationRow());
    fixture.detectChanges();

    const banner = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="notification-resend-error"]',
    );
    expect(banner?.textContent).toContain(message);
  });

  /** `destroy` answers 400, not 404, for an id that no longer exists. */
  it('treats a 400 from destroy as already-deleted and reloads', () => {
    api.destroyRecord.mockReturnValue(throwError(() => ({ statusCode: 400, message: 'failed' })));
    const before = api.listRecords.mock.calls.length;

    (fixture.componentInstance as unknown as { destroy(row: AdminNotification): void }).destroy(
      notificationRow(),
    );

    expect(api.listRecords.mock.calls.length).toBeGreaterThan(before);
  });

  it('renders the filtered-empty state with a clear action', async () => {
    TestBed.resetTestingModule();
    await configure({ page: '1', status: 'failed' });
    api.listRecords.mockReturnValue(of(page([])));
    signInWith(['notifications.show']);

    const local = TestBed.createComponent(NotificationListComponent);
    local.detectChanges();
    await local.whenStable();
    local.detectChanges();

    const host = local.nativeElement as HTMLElement;
    expect(host.textContent).toContain('notifications.list.filteredEmpty.title');
  });
});

function page(items: readonly AdminNotification[]): Paginated<AdminNotification> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

function notificationRow(): AdminNotification {
  return {
    id: 9001,
    title: 'Payment failed',
    message: 'A payment could not be captured.',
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
