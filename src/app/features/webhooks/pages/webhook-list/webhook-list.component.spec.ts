import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { TenantWebhook } from '@domain/models/webhook.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import { WebhookListComponent } from './webhook-list.component';

describe('WebhookListComponent', () => {
  let fixture: ComponentFixture<WebhookListComponent>;
  let api: {
    listRecords: ReturnType<typeof vi.fn>;
    unblock: ReturnType<typeof vi.fn>;
    eventCatalog: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };

  function configure(rows: readonly TenantWebhook[] = [webhookRow()]) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = {
      listRecords: vi.fn(() => of(page(rows))),
      unblock: vi.fn(() => of(rows[0])),
      eventCatalog: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    return TestBed.configureTestingModule({
      imports: [WebhookListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WebhooksApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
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
  }

  async function render(
    permissions: Parameters<typeof signInWith>[0],
    rows: readonly TenantWebhook[] = [webhookRow()],
  ) {
    TestBed.resetTestingModule();
    await configure(rows);
    signInWith(permissions);
    fixture = TestBed.createComponent(WebhookListComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('round-trips the URL query through the list request', async () => {
    await render(['webhook-deliveries.show']);
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** `queryForAdmin()` honours `per_page` and reads no sort params. */
  it('declares the server-honoured page sizes and no sortable columns', async () => {
    await render(['webhook-deliveries.show']);
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('sortState' in fixture.componentInstance).toBe(false);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  it('resolves the owning tenant name from the cached lookup', async () => {
    const host = await render(['webhook-deliveries.show']);
    expect(host.textContent).toContain('Acme');
  });

  it('renders each registered event, including one with no enum class behind it', async () => {
    const host = await render(['webhook-deliveries.show']);
    expect(host.textContent).toContain('order.placed');
    // A value no catalogue knows about still renders rather than disappearing.
    expect(host.textContent).toContain('tenant.invented.event');
  });

  /**
   * The two "not delivering" reasons are different states and must read
   * differently: `is_blocked` is the platform kill-switch, `disabled_at` is the
   * automatic back-stop, and an unblock clears only the first.
   */
  describe('blocked versus auto-disabled', () => {
    it('shows both chips when both states hold, plus the block reason', async () => {
      const host = await render(
        ['webhook-deliveries.show'],
        [
          webhookRow({
            is_blocked: true,
            blocked_at: '2026-09-01T10:00:00+00:00',
            block_reason: 'Abusive endpoint',
            disabled_at: '2026-08-20T10:00:00+00:00',
            is_active: 0,
          }),
        ],
      );

      const state = host.querySelector('[data-testid="webhook-state"]')!;
      expect(state.textContent).toContain('webhooks.state.blocked');
      expect(state.textContent).toContain('webhooks.state.autoDisabled');
      expect(host.querySelector('[data-testid="webhook-block-reason"]')?.textContent).toContain(
        'Abusive endpoint',
      );
    });

    it('shows only the auto-disabled chip when the platform never blocked it', async () => {
      const host = await render(
        ['webhook-deliveries.show'],
        [webhookRow({ disabled_at: '2026-08-20T10:00:00+00:00', is_active: 0 })],
      );

      const state = host.querySelector('[data-testid="webhook-state"]')!;
      expect(state.textContent).toContain('webhooks.state.autoDisabled');
      expect(state.textContent).not.toContain('webhooks.state.blocked');
    });

    it('falls back to active/inactive when neither state holds', async () => {
      const active = await render(['webhook-deliveries.show']);
      expect(active.querySelector('[data-testid="webhook-state"]')!.textContent).toContain(
        'webhooks.state.active',
      );

      const inactive = await render(['webhook-deliveries.show'], [webhookRow({ is_active: 0 })]);
      expect(inactive.querySelector('[data-testid="webhook-state"]')!.textContent).toContain(
        'webhooks.state.inactive',
      );
    });
  });

  describe('permission gating', () => {
    it('offers no block or unblock control with the read key alone', async () => {
      const host = await render(['webhook-deliveries.show']);
      expect(host.querySelector('[data-testid="webhook-block-action"]')).toBeNull();
      expect(host.querySelector('[data-testid="webhook-unblock-action"]')).toBeNull();
    });

    it('shows block only on an unblocked row, and only with webhooks.block', async () => {
      const host = await render(['webhook-deliveries.show', 'webhooks.block']);
      expect(host.querySelector('[data-testid="webhook-block-action"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="webhook-unblock-action"]')).toBeNull();
    });

    it('shows unblock only on a blocked row, and only with webhooks.unblock', async () => {
      const blocked = [webhookRow({ is_blocked: true, is_active: 0 })];

      const withoutKey = await render(['webhook-deliveries.show', 'webhooks.block'], blocked);
      expect(withoutKey.querySelector('[data-testid="webhook-unblock-action"]')).toBeNull();

      const withKey = await render(['webhook-deliveries.show', 'webhooks.unblock'], blocked);
      expect(withKey.querySelector('[data-testid="webhook-unblock-action"]')).not.toBeNull();
      expect(withKey.querySelector('[data-testid="webhook-block-action"]')).toBeNull();
    });
  });

  it('confirms before unblocking and refetches the list afterwards', async () => {
    const host = await render(
      ['webhook-deliveries.show', 'webhooks.unblock'],
      [webhookRow({ is_blocked: true, is_active: 0 })],
    );

    api.listRecords.mockClear();
    host.querySelector<HTMLButtonElement>('[data-testid="webhook-unblock-action"]')!.click();

    // The confirm dialog is the only path to the endpoint.
    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(api.unblock).toHaveBeenCalledWith(12, expect.anything());
    expect(api.listRecords).toHaveBeenCalled();
  });

  /**
   * `POST /unblock` clears the block stamps only: it does not restore
   * `is_active` and does not clear `disabled_at`. The copy has to say so, so a
   * row carrying both states gets the longer body key.
   */
  it('warns that unblocking does not clear an automatic disablement', async () => {
    const host = await render(
      ['webhook-deliveries.show', 'webhooks.unblock'],
      [webhookRow({ is_blocked: true, is_active: 0, disabled_at: '2026-08-20T10:00:00+00:00' })],
    );

    host.querySelector<HTMLButtonElement>('[data-testid="webhook-unblock-action"]')!.click();

    expect(dialog.open.mock.calls[0]![1].data.body).toBe('webhooks.unblock.bodyAutoDisabled');
  });

  /**
   * There is no admin replay route and the signing secret is never serialized,
   * so neither affordance may exist anywhere on this screen.
   */
  it('offers no replay and no secret reveal', async () => {
    const host = await render(['webhook-deliveries.show', 'webhooks.block', 'webhooks.unblock']);

    expect(host.querySelector('[data-testid="webhook-replay-action"]')).toBeNull();
    expect(host.querySelector('[data-testid="webhook-secret-reveal"]')).toBeNull();
    expect(host.textContent).not.toContain('webhooks.actions.replay');
    expect(host.textContent).not.toContain('webhooks.actions.revealSecret');
    expect('replay' in fixture.componentInstance).toBe(false);
    expect('revealSecret' in fixture.componentInstance).toBe(false);
  });

  it('links a row to its own delivery queue by webhook id', async () => {
    await render(['webhook-deliveries.show']);
    expect(fixture.componentInstance.deliveriesLink()).toEqual(['/webhooks', 'deliveries']);
    expect(fixture.componentInstance.deliveriesQueryParams(webhookRow())).toEqual({
      tenantWebhookId: '12',
    });
  });
});

function page(items: readonly TenantWebhook[]) {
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

function webhookRow(overrides: Partial<TenantWebhook> = {}): TenantWebhook {
  return {
    id: 12,
    tenant_id: 4,
    url: 'https://hooks.example.test/orders',
    // `events` is a free string array — the second value is deliberately not in
    // any catalogue, to prove unknown values still render.
    events: ['order.placed', 'tenant.invented.event'],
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
