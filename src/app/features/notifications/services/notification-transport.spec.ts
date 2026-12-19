import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { Paginated } from '@core/models/paginated.model';
import { NotificationType } from '@domain/enums/notification-type';
import { MyNotification } from '../models/notification.model';
import {
  NOTIFICATION_POLL_INTERVAL_MS,
  PollingNotificationTransport,
} from './notification-transport';
import { NotificationsApiService } from './notifications-api.service';

/**
 * A `document` stand-in whose `visibilityState` is writable, so the pause path
 * can be driven without a real browser tab.
 */
function createDocumentStub() {
  const listeners = new Map<string, Set<EventListener>>();

  return {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener(type: string, listener: EventListener) {
      const set = listeners.get(type) ?? new Set<EventListener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener);
    },
    listenerCount(type: string) {
      return listeners.get(type)?.size ?? 0;
    },
    emit(type: string) {
      listeners.get(type)?.forEach((listener) => listener(new Event(type)));
    },
  };
}

describe('PollingNotificationTransport', () => {
  let api: {
    listMine: ReturnType<typeof vi.fn>;
    markMineAsRead: ReturnType<typeof vi.fn>;
    markAllMineAsRead: ReturnType<typeof vi.fn>;
  };
  let documentStub: ReturnType<typeof createDocumentStub>;

  function configure() {
    api = {
      listMine: vi.fn(() => of(page([row()]))),
      markMineAsRead: vi.fn(() => of(undefined)),
      markAllMineAsRead: vi.fn(() => of({ count: 1 })),
    };
    documentStub = createDocumentStub();

    TestBed.configureTestingModule({
      providers: [
        { provide: NotificationsApiService, useValue: api },
        { provide: DOCUMENT, useValue: documentStub },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });

    return TestBed.inject(PollingNotificationTransport);
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('fetches immediately on start and then on every interval tick', () => {
    const transport = configure();

    transport.start();
    expect(api.listMine).toHaveBeenCalledTimes(1);
    // Every poll must opt out of the global loading bar.
    expect(api.listMine.mock.calls[0]![1]).toEqual({ background: true });

    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS);
    expect(api.listMine).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS * 2);
    expect(api.listMine).toHaveBeenCalledTimes(4);

    transport.stop();
  });

  it('asks for a short page, not the list default', () => {
    const transport = configure();
    transport.start();

    expect(api.listMine.mock.calls[0]![0]).toEqual({ page: 1, per_page: 10 });
    transport.stop();
  });

  it('uses the mailbox count across pages', () => {
    const transport = configure();
    api.listMine.mockReturnValue(
      of({ ...page([row({ id: 1 }), row({ id: 2, is_read: true })]), unread_count: 31 }),
    );

    transport.start();

    expect(transport.notifications()).toHaveLength(2);
    expect(transport.unreadCount()).toBe(31);
    expect(transport.status()).toBe('ready');

    transport.stop();
  });

  it('starting twice does not double the schedule', () => {
    const transport = configure();

    transport.start();
    transport.start();
    expect(api.listMine).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS);
    expect(api.listMine).toHaveBeenCalledTimes(2);

    transport.stop();
  });

  // --- Visibility ---

  it('pauses while the document is hidden and resumes on return', () => {
    const transport = configure();

    transport.start();
    expect(api.listMine).toHaveBeenCalledTimes(1);
    expect(transport.paused()).toBe(false);

    documentStub.visibilityState = 'hidden';
    documentStub.emit('visibilitychange');
    expect(transport.paused()).toBe(true);

    // A backgrounded tab issues nothing, however long it stays there.
    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS * 5);
    expect(api.listMine).toHaveBeenCalledTimes(1);

    documentStub.visibilityState = 'visible';
    documentStub.emit('visibilitychange');
    // Returning refreshes at once rather than making the operator wait a tick.
    expect(api.listMine).toHaveBeenCalledTimes(2);
    expect(transport.paused()).toBe(false);

    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS);
    expect(api.listMine).toHaveBeenCalledTimes(3);

    transport.stop();
  });

  it('never issues a first request when started in a hidden tab', () => {
    const transport = configure();
    documentStub.visibilityState = 'hidden';

    transport.start();

    expect(api.listMine).not.toHaveBeenCalled();
    expect(transport.paused()).toBe(true);

    transport.stop();
  });

  // --- Cancellation ---

  it('stop() clears the schedule, drops the listener and cancels the in-flight request', () => {
    const transport = configure();
    const pending = new Subject<Paginated<MyNotification> | undefined>();
    api.listMine.mockReturnValue(pending);

    transport.start();
    expect(documentStub.listenerCount('visibilitychange')).toBe(1);
    expect(pending.observed).toBe(true);

    transport.stop();

    expect(documentStub.listenerCount('visibilitychange')).toBe(0);
    expect(pending.observed).toBe(false);

    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS * 3);
    expect(api.listMine).toHaveBeenCalledTimes(1);
  });

  it('destroying the injector stops the transport', () => {
    const transport = configure();
    transport.start();
    expect(documentStub.listenerCount('visibilitychange')).toBe(1);

    TestBed.resetTestingModule();

    expect(documentStub.listenerCount('visibilitychange')).toBe(0);
    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS * 3);
    expect(api.listMine).toHaveBeenCalledTimes(1);
  });

  it('a superseded poll cannot overwrite the newest rows', () => {
    const transport = configure();
    const first = new Subject<Paginated<MyNotification> | undefined>();
    api.listMine.mockReturnValueOnce(first);
    api.listMine.mockReturnValue(of(page([row({ id: 99, title: 'Newest' })])));

    transport.start();
    // The next tick cancels the still-open first request.
    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS);
    expect(transport.notifications()[0]?.title).toBe('Newest');

    first.next(page([row({ id: 1, title: 'Stale' })]));
    expect(transport.notifications()[0]?.title).toBe('Newest');

    transport.stop();
  });

  // --- Failure and mutations ---

  it('a failed poll is silent and the schedule keeps running', () => {
    const transport = configure();
    api.listMine.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));

    transport.start();
    expect(transport.status()).toBe('error');

    api.listMine.mockReturnValue(of(page([row()])));
    vi.advanceTimersByTime(NOTIFICATION_POLL_INTERVAL_MS);
    expect(transport.status()).toBe('ready');

    transport.stop();
  });

  it('uses the server response after marking a row as read', () => {
    const transport = configure();
    const response = new Subject<{ unread_count: number }>();
    api.markMineAsRead.mockReturnValue(response);
    transport.start();
    expect(transport.unreadCount()).toBe(1);

    transport.markAsRead(1);

    expect(api.markMineAsRead).toHaveBeenCalledWith(1);
    expect(transport.unreadCount()).toBe(1);

    api.listMine.mockReturnValue(of({ ...page([row({ is_read: true })]), unread_count: 0 }));
    response.next({ unread_count: 0 });
    response.complete();
    expect(transport.unreadCount()).toBe(0);

    transport.stop();
  });

  it('does not call the API for a row that is already read', () => {
    const transport = configure();
    api.listMine.mockReturnValue(of(page([row({ is_read: true })])));
    transport.start();

    transport.markAsRead(1);

    expect(api.markMineAsRead).not.toHaveBeenCalled();
    transport.stop();
  });

  it('marks everything read in one call and refetches when that fails', () => {
    const transport = configure();
    transport.start();
    expect(api.listMine).toHaveBeenCalledTimes(1);

    api.markAllMineAsRead.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));
    transport.markAllAsRead();

    expect(api.markAllMineAsRead).toHaveBeenCalledTimes(1);
    // The failure re-reads rather than guessing at the server state.
    expect(api.listMine).toHaveBeenCalledTimes(2);

    transport.stop();
  });

  it('refresh() is a no-op before start', () => {
    const transport = configure();

    transport.refresh();

    expect(api.listMine).not.toHaveBeenCalled();
  });
});

function page(items: readonly MyNotification[]): Paginated<MyNotification> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

function row(overrides: Partial<MyNotification> = {}): MyNotification {
  return {
    id: 1,
    title: 'Welcome aboard',
    message: 'Your operator account is ready.',
    type: NotificationType.SYSTEM_ANNOUNCEMENT,
    channel: 'database',
    status: 'sent',
    data: {},
    is_read: false,
    read_at: null,
    sent_at: '2026-08-01T10:03:58+00:00',
    created_at: '2026-08-01T10:03:58+00:00',
    ...overrides,
  };
}
