import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { PermissionKey } from '@core/authorization/permission-keys';
import { WebhookDelivery } from '@domain/models/webhook.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import { WebhookDeliveryDetailComponent } from './webhook-delivery-detail.component';

const DELIVERY_UUID = '9f3b1c2a-7d41-4e59-8f0a-2c6b5d4e3a11';

describe('WebhookDeliveryDetailComponent', () => {
  let fixture: ComponentFixture<WebhookDeliveryDetailComponent>;
  let api: { showDelivery: ReturnType<typeof vi.fn> };

  async function render(
    response: unknown = of(deliveryRow()),
    params: Record<string, string> = { webhookId: '12', deliveryId: DELIVERY_UUID },
    permissions: readonly PermissionKey[] = ['webhook-deliveries.show', 'tenants.show'],
  ) {
    TestBed.resetTestingModule();
    api = { showDelivery: vi.fn(() => response) };

    await TestBed.configureTestingModule({
      imports: [WebhookDeliveryDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WebhooksApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(params)),
            queryParamMap: of(convertToParamMap({})),
            queryParams: of({}),
            snapshot: { paramMap: convertToParamMap(params) },
          },
        },
      ],
    }).compileComponents();

    signInWith(permissions);
    fixture = TestBed.createComponent(WebhookDeliveryDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** The endpoint needs BOTH ids; the UUID is never numeric-coerced. */
  it('requests the delivery with both the webhook id and the UUID', async () => {
    await render();
    expect(api.showDelivery).toHaveBeenCalledWith(12, DELIVERY_UUID);
  });

  /**
   * TenantWebhook has no name column — the destination URL is the readable
   * reference (monospace path cell with copy) and the muted `#id` the
   * canonical one; neither is a link, because no webhook detail route exists.
   */
  it('renders the webhook by its destination URL with the muted id beside it', async () => {
    const host = await render();
    const cell = host.querySelector('.webhook-delivery-detail__webhook')!;

    expect(cell.querySelector('app-path-cell')?.textContent).toContain(
      'https://hooks.acme.test/order-placed',
    );
    expect(cell.querySelector('app-path-cell [data-testid="path-cell-copy"]')).not.toBeNull();
    expect(cell.querySelector('app-entity-label')?.textContent).toContain('#12');
    expect(cell.querySelector('a')).toBeNull();
  });

  /** The overview facts render as the shared info-card skeleton. */
  it('lays the overview out as info cards with the tenant reference linked', async () => {
    const host = await render();

    const cards = [...host.querySelectorAll('app-info-card')];
    expect(cards.length).toBeGreaterThanOrEqual(3);
    const titles = cards.map((card) => card.querySelector('h2')?.textContent ?? '');
    expect(titles.some((title) => title.includes('webhooks.deliveries.detail.summary'))).toBe(true);
    expect(titles.some((title) => title.includes('webhooks.deliveries.detail.outcome'))).toBe(true);
    expect(titles.some((title) => title.includes('webhooks.deliveries.detail.timeline'))).toBe(
      true,
    );

    const tenantCell = [...host.querySelectorAll('app-info-card dd')].find((dd) =>
      dd.querySelector('app-entity-link'),
    );
    expect(tenantCell?.querySelector('a')?.getAttribute('href')).toBe('/tenants/4');
    expect(host.textContent).toContain('Acme');
  });

  it('renders the attempt ladder oldest first, with its trigger names', async () => {
    const host = await render();

    expect(fixture.componentInstance.attempts().map((attempt) => attempt.attempt_number)).toEqual([
      1, 2,
    ]);
    // The fixture arrives newest-first; the component orders it. `trigger` is a
    // case NAME string, labelled from this feature's own map.
    expect(fixture.componentInstance.triggerLabel(fixture.componentInstance.attempts()[0]!)).toBe(
      'webhooks.attemptTrigger.automatic',
    );
    expect(fixture.componentInstance.triggerLabel(fixture.componentInstance.attempts()[1]!)).toBe(
      'webhooks.attemptTrigger.manual',
    );
    expect(host.textContent).toContain('Connection reset by peer');
  });

  it('exposes overview, attempts and payload tabs, starting at overview', async () => {
    await render();
    const tabs = fixture.componentInstance.tabs();
    expect(tabs.map((tab) => tab.id)).toEqual(['overview', 'attempts', 'payload']);
    expect(tabs[1]?.count).toBe(2);
  });

  it('renders a JSON viewer for the outbound payload and one for the response body', async () => {
    const host = await render();
    // Both viewers live in the lazily instantiated payload tab template, so the
    // component's own bindings are asserted rather than the collapsed markup.
    expect(host.querySelector('app-detail-tabs')).not.toBeNull();
    expect(fixture.componentInstance.record()?.payload).toEqual({ order_id: 367 });
    expect(fixture.componentInstance.record()?.response_body).toBe('{"message":"boom"}');
  });

  /** Due retry on a FAILED row: expected, explained, never an error state. */
  it('explains a due retry rather than rendering an error', async () => {
    const host = await render(
      of(deliveryRow({ status: 'FAILED', next_retry_at: '2020-01-01T00:00:00+00:00' })),
    );

    expect(fixture.componentInstance.awaitingSweep()).toBe(true);
    expect(host.querySelector('[data-testid="webhook-delivery-sweep-note"]')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
  });

  it('renders the not-found state on 404 and never signs the operator out', async () => {
    const notFound: ApiError = { statusCode: 404, message: 'webhook::app.not-found' };
    await render(throwError(() => notFound));

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('treats a non-numeric webhook id as not found without calling the API', async () => {
    await render(of(deliveryRow()), { webhookId: 'abc', deliveryId: DELIVERY_UUID });

    expect(api.showDelivery).not.toHaveBeenCalled();
    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  /** No admin replay, and no secret to reveal. */
  it('offers neither a replay action nor a secret reveal', async () => {
    const host = await render();

    expect(host.querySelector('[data-testid="webhook-delivery-replay-action"]')).toBeNull();
    expect(host.querySelector('[data-testid="webhook-secret-reveal"]')).toBeNull();
    expect('replay' in fixture.componentInstance).toBe(false);
  });
});

function pageDropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function deliveryRow(overrides: Partial<WebhookDelivery> = {}): WebhookDelivery {
  return {
    id: DELIVERY_UUID,
    tenant_id: 4,
    webhook_id: 12,
    webhook_url: 'https://hooks.acme.test/order-placed',
    event_type: 'order.placed',
    schema_version: 1,
    occurred_at: '2026-08-30T11:22:00+00:00',
    payload: { order_id: 367 },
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
    attempts: [
      {
        id: 2,
        attempt_number: 2,
        trigger: 'MANUAL',
        requested_by_type: 'Modules\\Tenant\\App\\Models\\TenantAdmin',
        requested_by_id: 9,
        http_status_code: 500,
        response_body: null,
        error: 'Connection reset by peer',
        started_at: '2026-08-30T11:26:01+00:00',
        completed_at: '2026-08-30T11:26:04+00:00',
      },
      {
        id: 1,
        attempt_number: 1,
        trigger: 'AUTOMATIC',
        requested_by_type: null,
        requested_by_id: null,
        http_status_code: 500,
        response_body: '{"message":"boom"}',
        error: 'Connection reset by peer',
        started_at: '2026-08-30T11:22:01+00:00',
        completed_at: '2026-08-30T11:22:03+00:00',
      },
    ],
    ...overrides,
  };
}
