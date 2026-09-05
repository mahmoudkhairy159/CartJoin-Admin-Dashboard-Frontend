import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { mapHttpError } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { TenantWebhook, WebhookDelivery } from '@domain/models/webhook.model';
import { apiUrl } from '../../../../testing/api-url';
import { WebhooksApiService } from './webhooks-api.service';

/** The UUID `public_id` a delivery is addressed by — never an int. */
const DELIVERY_UUID = '9f3b1c2a-7d41-4e59-8f0a-2c6b5d4e3a11';

describe('WebhooksApiService', () => {
  let service: WebhooksApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(WebhooksApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('GET /webhooks', () => {
    it('lists defaulting to page 1 and the server default per_page', () => {
      service.listRecords().subscribe();
      const request = http.expectOne(apiUrl('/webhooks?page=1&per_page=15'));
      expect(request.request.method).toBe('GET');
      request.flush(pageEnvelope([]));
    });

    it('sends every filter TenantWebhookFilter implements', () => {
      let result: Paginated<TenantWebhook> | undefined;

      service
        .listRecords({
          page: 2,
          per_page: 25,
          search: 'hooks.example',
          tenantId: 4,
          isActive: 1,
          event: 'order.placed',
          blocked: 0,
          disabled: 1,
          dateRange: ['2026-08-01', '2026-08-31'],
        })
        .subscribe((value) => {
          result = value;
        });

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/webhooks'));
      const params = request.request.params;
      expect(params.get('page')).toBe('2');
      expect(params.get('per_page')).toBe('25');
      expect(params.get('search')).toBe('hooks.example');
      expect(params.get('tenantId')).toBe('4');
      expect(params.get('isActive')).toBe('1');
      expect(params.get('event')).toBe('order.placed');
      expect(params.get('blocked')).toBe('0');
      expect(params.get('disabled')).toBe('1');

      request.flush(pageEnvelope([webhookRow()]));
      expect(result?.items[0]?.url).toBe('https://hooks.example.test/orders');
    });

    /** `whereBetween` runs only for a genuine two-element array. */
    it('serializes dateRange as a two-element query array, not a scalar', () => {
      service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/webhooks'));
      expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
      expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
      expect(request.request.params.has('dateRange')).toBe(false);
      request.flush(pageEnvelope([]));
    });

    /** `queryForAdmin()` is `filter()` + `latest()`; sort params are never read. */
    it('never sends sortBy or sortDirection', () => {
      service.listRecords({ sort: { field: 'url', direction: 'asc' } }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/webhooks'));
      expect(request.request.params.has('sortBy')).toBe(false);
      expect(request.request.params.has('sortDirection')).toBe(false);
      request.flush(pageEnvelope([]));
    });
  });

  describe('GET /webhooks/deliveries', () => {
    it('lists on the deliveries path with every implemented filter', () => {
      let result: Paginated<WebhookDelivery> | undefined;

      service
        .listDeliveries({
          page: 3,
          per_page: 50,
          search: 'order',
          status: 'FAILED',
          tenantId: 4,
          tenantWebhookId: '12',
          eventType: 'order.placed',
          deliveryId: DELIVERY_UUID,
          dateRange: ['2026-08-01', '2026-08-31'],
        })
        .subscribe((value) => {
          result = value;
        });

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/webhooks/deliveries'),
      );
      const params = request.request.params;
      expect(request.request.method).toBe('GET');
      expect(params.get('page')).toBe('3');
      expect(params.get('per_page')).toBe('50');
      expect(params.get('search')).toBe('order');
      // The enum case NAME, exactly as the resource emits it.
      expect(params.get('status')).toBe('FAILED');
      expect(params.get('tenantId')).toBe('4');
      expect(params.get('tenantWebhookId')).toBe('12');
      expect(params.get('eventType')).toBe('order.placed');
      expect(params.get('deliveryId')).toBe(DELIVERY_UUID);
      expect(params.get('dateRange[0]')).toBe('2026-08-01');
      expect(params.get('dateRange[1]')).toBe('2026-08-31');

      request.flush(deliveryPageEnvelope([deliveryRow()]));
      // The UUID survives the round trip as a string.
      expect(result?.items[0]?.id).toBe(DELIVERY_UUID);
      expect(typeof result?.items[0]?.id).toBe('string');
    });
  });

  describe('GET /webhooks/{webhook}/deliveries/{delivery}', () => {
    it('composes BOTH ids into the path and keeps the UUID a string', () => {
      let result: WebhookDelivery | undefined;

      service.showDelivery(12, DELIVERY_UUID).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(apiUrl(`/webhooks/12/deliveries/${DELIVERY_UUID}`));
      expect(request.request.method).toBe('GET');
      request.flush({ success: true, statusCode: 200, data: deliveryRow(true) });

      expect(result?.id).toBe(DELIVERY_UUID);
      expect(result?.attempts?.length).toBe(2);
      expect(result?.attempts?.[0]?.trigger).toBe('AUTOMATIC');
    });

    /**
     * The error interceptor is what turns an `HttpErrorResponse` into the
     * `ApiError` a page branches on. It is not wired into this TestBed (it
     * pulls in the whole session/renewal graph), so its pure mapper is applied
     * directly — same function, same contract.
     */
    it('renders 404 as an ApiError the caller maps to a not-found state', () => {
      let raw: unknown;

      service.showDelivery(12, DELIVERY_UUID).subscribe({
        error: (error: unknown) => {
          raw = error;
        },
      });

      http
        .expectOne(apiUrl(`/webhooks/12/deliveries/${DELIVERY_UUID}`))
        .flush(
          { success: false, statusCode: 404, message: 'webhook::app.not-found' },
          { status: 404, statusText: 'Not Found' },
        );

      const mapped: ApiError = mapHttpError(raw);
      expect(mapped.statusCode).toBe(404);
      expect(mapped.message).toBe('webhook::app.not-found');
    });
  });

  describe('POST /webhooks/{webhook}/block', () => {
    it('sends only { reason } — never tenant_id, which the request prohibits', () => {
      service.block(12, { reason: 'Abusive endpoint' }).subscribe();

      const request = http.expectOne(apiUrl('/webhooks/12/block'));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ reason: 'Abusive endpoint' });
      expect(Object.keys(request.request.body as object)).toEqual(['reason']);

      request.flush({ success: true, statusCode: 200, data: webhookRow({ is_blocked: true }) });
    });

    it('surfaces a 422 with the reason field intact, ready for form mapping', () => {
      let raw: unknown;

      service.block(12, { reason: '' }).subscribe({
        error: (error: unknown) => {
          raw = error;
        },
      });

      http.expectOne(apiUrl('/webhooks/12/block')).flush(
        {
          success: false,
          statusCode: 422,
          message: 'webhook::app.validation-failed',
          errors: { reason: ['The reason field is required.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );

      const mapped: ApiError = mapHttpError(raw);
      expect(mapped.statusCode).toBe(422);
      expect(mapped.errors?.['reason']).toEqual(['The reason field is required.']);
    });

    it('reports a 403 as a permission error, not a session error', () => {
      let raw: unknown;

      service.block(12, { reason: 'Abusive endpoint' }).subscribe({
        error: (error: unknown) => {
          raw = error;
        },
      });

      http
        .expectOne(apiUrl('/webhooks/12/block'))
        .flush(
          { success: false, statusCode: 403, message: 'errors.forbidden' },
          { status: 403, statusText: 'Forbidden' },
        );

      // 403 is a permission error: surfaced, never a sign-out (hard rule 4).
      expect(mapHttpError(raw).statusCode).toBe(403);
    });
  });

  describe('POST /webhooks/{webhook}/unblock', () => {
    it('sends no request body at all', () => {
      service.unblock(12).subscribe();

      const request = http.expectOne(apiUrl('/webhooks/12/unblock'));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();

      request.flush({ success: true, statusCode: 200, data: webhookRow() });
    });
  });

  /** `X-Tenant-ID` belongs to the vendor/storefront surfaces, never this one. */
  it('never attaches X-Tenant-ID on any of the five routes', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const list = http.expectOne((candidate) => candidate.url === apiUrl('/webhooks'));
    expect(list.request.headers.has('X-Tenant-ID')).toBe(false);
    list.flush(pageEnvelope([]));

    service.listDeliveries({ tenantId: 4 }).subscribe();
    const deliveries = http.expectOne(
      (candidate) => candidate.url === apiUrl('/webhooks/deliveries'),
    );
    expect(deliveries.request.headers.has('X-Tenant-ID')).toBe(false);
    deliveries.flush(deliveryPageEnvelope([]));

    service.showDelivery(12, DELIVERY_UUID).subscribe();
    const show = http.expectOne(apiUrl(`/webhooks/12/deliveries/${DELIVERY_UUID}`));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: deliveryRow() });

    service.block(12, { reason: 'x' }).subscribe();
    const block = http.expectOne(apiUrl('/webhooks/12/block'));
    expect(block.request.headers.has('X-Tenant-ID')).toBe(false);
    block.flush({ success: true, statusCode: 200, data: webhookRow() });

    service.unblock(12).subscribe();
    const unblock = http.expectOne(apiUrl('/webhooks/12/unblock'));
    expect(unblock.request.headers.has('X-Tenant-ID')).toBe(false);
    unblock.flush({ success: true, statusCode: 200, data: webhookRow() });
  });
});

function pageEnvelope(items: readonly TenantWebhook[]) {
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
      },
    },
  };
}

function deliveryPageEnvelope(items: readonly WebhookDelivery[]) {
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
      },
    },
  };
}

function webhookRow(overrides: Partial<TenantWebhook> = {}): TenantWebhook {
  return {
    id: 12,
    tenant_id: 4,
    url: 'https://hooks.example.test/orders',
    events: ['order.placed', 'payment.succeeded'],
    is_active: 1,
    is_blocked: false,
    block_reason: null,
    consecutive_failures: 0,
    failure_started_at: null,
    disabled_at: null,
    secret_last_rotated_at: '2026-07-02T09:00:00+00:00',
    last_triggered_at: '2026-08-30T11:22:33+00:00',
    last_status_code: 200,
    blocked_at: null,
    blocked_by_admin_id: null,
    created_at: '2026-06-21T08:00:00+00:00',
    updated_at: '2026-08-30T11:22:33+00:00',
    ...overrides,
  };
}

function deliveryRow(withAttempts = false): WebhookDelivery {
  return {
    id: DELIVERY_UUID,
    tenant_id: 4,
    webhook_id: 12,
    event_type: 'order.placed',
    schema_version: 1,
    occurred_at: '2026-08-30T11:22:00+00:00',
    payload: { order_id: 367, total: '220.10' },
    status: 'FAILED',
    http_status_code: 500,
    response_body: '{"message":"boom"}',
    last_error: 'Connection reset by peer',
    attempt_count: 2,
    manual_replay_count: 1,
    next_retry_at: '2026-08-30T11:27:00+00:00',
    delivered_at: null,
    exhausted_at: null,
    created_at: '2026-08-30T11:22:01+00:00',
    ...(withAttempts
      ? {
          attempts: [
            {
              id: 1,
              attempt_number: 1,
              trigger: 'AUTOMATIC' as const,
              requested_by_type: null,
              requested_by_id: null,
              http_status_code: 500,
              response_body: '{"message":"boom"}',
              error: 'Connection reset by peer',
              started_at: '2026-08-30T11:22:01+00:00',
              completed_at: '2026-08-30T11:22:03+00:00',
            },
            {
              id: 2,
              attempt_number: 2,
              trigger: 'MANUAL' as const,
              requested_by_type: 'Modules\\Tenant\\App\\Models\\TenantAdmin',
              requested_by_id: 9,
              http_status_code: 500,
              response_body: null,
              error: 'Connection reset by peer',
              started_at: '2026-08-30T11:26:01+00:00',
              completed_at: '2026-08-30T11:26:04+00:00',
            },
          ],
        }
      : {}),
  };
}
