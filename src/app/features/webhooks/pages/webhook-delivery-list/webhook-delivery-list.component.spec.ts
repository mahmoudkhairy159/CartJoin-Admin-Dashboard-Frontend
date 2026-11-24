import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { WebhookDelivery } from '@domain/models/webhook.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import { WebhookDeliveryListComponent } from './webhook-delivery-list.component';

const DELIVERY_UUID = '9f3b1c2a-7d41-4e59-8f0a-2c6b5d4e3a11';

describe('WebhookDeliveryListComponent', () => {
  let fixture: ComponentFixture<WebhookDeliveryListComponent>;
  let api: { listDeliveries: ReturnType<typeof vi.fn>; eventCatalog: ReturnType<typeof vi.fn> };

  async function render(
    rows: readonly WebhookDelivery[] = [deliveryRow()],
    params: Record<string, string> = { page: '1' },
  ) {
    TestBed.resetTestingModule();
    const queryParamMap = convertToParamMap(params);
    api = { listDeliveries: vi.fn(() => of(page(rows))), eventCatalog: vi.fn(() => of(undefined)) };

    await TestBed.configureTestingModule({
      imports: [WebhookDeliveryListComponent],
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
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();

    // `tenants.show` so the tenant reference column renders its link.
    signInWith(['webhook-deliveries.show', 'tenants.show']);
    fixture = TestBed.createComponent(WebhookDeliveryListComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists on the deliveries endpoint with the URL query', async () => {
    await render();
    await fixture.whenStable();
    expect(api.listDeliveries).toHaveBeenCalled();
    expect(api.listDeliveries.mock.calls[0]![0].page).toBe(1);
  });

  /** The UUID is a string end to end: in the row, the link, and the filter. */
  it('keeps the delivery UUID a string and links the detail route by BOTH ids', async () => {
    const host = await render();

    expect(fixture.componentInstance.detailLink(deliveryRow())).toEqual([
      '/webhooks',
      12,
      'deliveries',
      DELIVERY_UUID,
    ]);
    // The cell truncates for width but the title carries the whole value.
    expect(host.querySelector('.webhook-delivery-list__id')?.getAttribute('title')).toBe(
      DELIVERY_UUID,
    );
  });

  it('reads the tenantWebhookId scope from the URL and shows it', async () => {
    const host = await render([deliveryRow()], { page: '1', tenantWebhookId: '12' });

    expect(api.listDeliveries.mock.calls[0]![0].tenantWebhookId).toBe('12');
    expect(host.querySelector('[data-testid="webhook-deliveries-scope"]')).toBeNull();
    const chip = host.querySelector<HTMLButtonElement>(
      '.filter-bar__chip[title="hooks.acme.test/order-placed"]',
    );
    expect(chip).not.toBeNull();
    expect(host.querySelector('.filter-bar__count')).toBeNull();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    chip!.click();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ tenantWebhookId: null }) }),
    );
  });

  /**
   * `next_retry_at` in the past on a FAILED row is expected — `tries = 1` on
   * the job, a per-attempt ladder, and a five-minute sweeper — so it must read
   * as a note, never as an error.
   */
  it('explains a due retry instead of flagging it as a fault', async () => {
    const host = await render([
      deliveryRow({ status: 'FAILED', next_retry_at: '2020-01-01T00:00:00+00:00' }),
    ]);

    expect(host.querySelector('[data-testid="webhook-delivery-sweep"]')).not.toBeNull();
    expect(host.querySelector('app-error-state')).toBeNull();
  });

  it('does not flag a delivered row as awaiting a sweep', async () => {
    const host = await render([
      deliveryRow({ status: 'DELIVERED', next_retry_at: '2020-01-01T00:00:00+00:00' }),
    ]);

    expect(host.querySelector('[data-testid="webhook-delivery-sweep"]')).toBeNull();
  });

  /** No admin replay route exists, so the screen says where redelivery lives. */
  it('offers no replay control and names the tenant app instead', async () => {
    const host = await render();

    expect(host.querySelector('[data-testid="webhook-delivery-replay-action"]')).toBeNull();
    expect(host.querySelector('[data-testid="webhook-deliveries-replay-note"]')).not.toBeNull();
    expect('replay' in fixture.componentInstance).toBe(false);
  });

  /**
   * TenantWebhook has no name column — the destination URL is the readable
   * reference (monospace path cell with copy), the muted `#id` the canonical
   * one, and neither is a link (no webhook detail route exists).
   */
  it('renders the webhook by its destination URL with the muted id beside it', async () => {
    const host = await render();
    const cell = host.querySelector('td.mat-column-webhook_id')!;

    expect(cell.querySelector('app-path-cell')?.textContent).toContain(
      'https://hooks.acme.test/order-placed',
    );
    expect(cell.querySelector('app-path-cell [data-testid="path-cell-copy"]')).not.toBeNull();
    expect(cell.querySelector('app-entity-label')?.textContent).toContain('#12');
    expect(cell.querySelector('a')).toBeNull();
  });

  it('degrades the webhook cell to the muted id when the URL is absent', async () => {
    const host = await render([deliveryRow({ webhook_url: null })]);
    const cell = host.querySelector('td.mat-column-webhook_id')!;

    expect(cell.querySelector('app-path-cell')?.textContent).toContain('webhooks.emptyValue');
    expect(cell.querySelector('app-entity-label')?.textContent).toContain('#12');
  });

  /** The tenant reference renders the shared name+ID treatment, linked. */
  it('links the tenant with the readable name treatment', async () => {
    const host = await render();
    const cell = host.querySelector('td.mat-column-tenant_name')!;

    expect(cell.querySelector('a')?.getAttribute('href')).toBe('/tenants/4');
    expect(cell.textContent).toContain('Acme');
    expect(cell.textContent).not.toContain('#4');
  });
});

function page(items: readonly WebhookDelivery[]) {
  return {
    items,
    pagination: { total: items.length, per_page: 15, current_page: 1, last_page: 1 },
  };
}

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
    ...overrides,
  };
}
