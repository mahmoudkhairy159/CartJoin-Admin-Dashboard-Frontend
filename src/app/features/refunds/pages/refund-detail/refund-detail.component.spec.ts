import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { RefundStatus } from '@domain/enums/refund-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import { Refund } from '@domain/models/refund.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { RefundsApiService } from '../../services/refunds-api.service';
import { RefundDetailComponent } from './refund-detail.component';

describe('RefundDetailComponent', () => {
  let fixture: ComponentFixture<RefundDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  function configure(id: string, response: Observable<Refund | never>, tab?: string) {
    api = { show: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [RefundDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: RefundsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id })),
            queryParamMap: of(convertToParamMap(tab ? { tab } : {})),
            snapshot: {
              paramMap: convertToParamMap({ id }),
              queryParamMap: convertToParamMap(tab ? { tab } : {}),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RefundDetailComponent);
    fixture.detectChanges();
  }

  it('renders the show response: summary facts, items and history from one call', () => {
    configure('9001', of(refundRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host.textContent).toContain('SEED-REF-1');
    expect(host.textContent).toContain('220.10');
    // Overview keeps the item tab available without duplicating its table.
    expect(host.textContent).toContain('refunds.detail.tabs.items');
  });

  it('keeps the amount once and the refunded items only in their tab', () => {
    configure('9001', of(refundRow()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-summary-strip')?.textContent).toContain('220.10');
    expect(host.querySelector('app-summary-strip app-relative-date')).toBeNull();
    expect(host.querySelector('mat-accordion')).toBeNull();
    expect(host.querySelectorAll('app-info-card').length).toBeGreaterThan(0);
    expect(host.querySelector('app-info-card')?.textContent).not.toContain('220.10');
    expect(host.textContent).not.toContain('Hand-woven rug');
  });

  it('sorts the status history newest-first', () => {
    configure('9001', of(refundRow()));
    const history = fixture.componentInstance.history();
    expect(history.length).toBe(2);
    expect(history[0]!.to_status).toBe(RefundStatus.SUCCEEDED);
    expect(history[1]!.to_status).toBe(RefundStatus.PENDING);
  });

  it('renders a neutral not-found state for 404 — never a logout', async () => {
    const error = { statusCode: 404, message: 'Not found' } as ApiError;
    configure(
      '404',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders not-found for 500 as well', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure(
      '404',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('navigates back to the refunds list', () => {
    configure('9001', of(refundRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/refunds']);
  });

  /** initiated_by/settled_by/withdrawn_by render as shared actor references. */
  it('renders the initiated/settled/withdrawn actor summary', () => {
    configure(
      '9001',
      of(
        refundRow({
          initiated_by: { type: 'admin', id: 7 },
          settled_by: { type: 'tenant_admin', id: 8 },
          withdrawn_at: '2026-08-03T09:00:00.000000Z',
          withdrawn_by: { type: 'vendor_admin', id: 9 },
        }),
      ),
    );
    const host = fixture.nativeElement as HTMLElement;

    // The kind is the primary label; the id is the muted secondary reference
    // of the shared readable name treatment.
    expect(host.textContent).toContain('refunds.actors.admin');
    expect(host.textContent).not.toContain('#7');
    expect(host.textContent).toContain('refunds.actors.tenant_admin');
    expect(host.textContent).not.toContain('#8');
    expect(host.textContent).toContain('refunds.actors.vendor_admin');
    expect(host.textContent).not.toContain('#9');
  });

  /**
   * `changed_by.type` can be a raw PHP FQCN (unmapped morph alias); it must
   * never reach the screen verbatim — an unmapped morph degrades to the
   * neutral unknown string, and the raw string never becomes the label.
   */
  it('never renders a raw actor class name for an unrecognised actor type', () => {
    configure('9001', of(refundRow()));

    const reference = fixture.componentInstance.actorReference({
      type: 'Modules\\Weird\\App\\Models\\Weird',
      id: 3,
    });

    expect(reference!.name).toBe('refunds.actors.unknown');
    expect(reference!.name).not.toContain('Modules\\Weird\\App\\Models\\Weird');
  });

  /** The timeline maps each history row onto the shared entries shape. */
  it('maps the status history onto the shared timeline entries', () => {
    configure(
      '9001',
      of(
        refundRow({
          status_history: [
            {
              from_status: RefundStatus.PENDING,
              to_status: RefundStatus.SUCCEEDED,
              comment: 'Seed: refund settled',
              changed_by: { type: 'admin', id: 7, name: 'Mona Fahmy' },
              created_at: '2026-08-02T10:04:11.000000Z',
            },
          ],
        }),
      ),
    );

    const entries = fixture.componentInstance.timelineEntries();
    expect(entries.length).toBe(1);
    expect(entries[0]!.label).toContain('refunds.status.pending');
    expect(entries[0]!.label).toContain('refunds.status.succeeded');
    expect(entries[0]!.variant).toBe('success');
    expect(entries[0]!.note).toBe('Seed: refund settled');
    expect(entries[0]!.actor?.name).toBe('Mona Fahmy');
  });

  /**
   * `findGlobal()` now loads `currency`, but the embed has no `name` — so
   * `CurrencyLookup` stays the preferred name source and the embedded `code`
   * the offline fallback; `null` hands the shared label the muted `#id`.
   */
  it('names the currency from CurrencyLookup, then the embedded code, then the muted id', () => {
    configure('9001', of(refundRow()));
    const component = fixture.componentInstance;

    expect(
      component.currencyLabel(refundRow({ currency: { id: 1, code: 'EGP', symbol: 'E£' } })),
    ).toBe('EGP');
    expect(component.currencyLabel(refundRow({ currency: undefined }))).toBeNull();
    expect(component.currencyLabel(refundRow({ currency_id: 77, currency: undefined }))).toBeNull();
  });

  /**
   * Money values render through the shared .app-money utility (verbatim
   * DECIMAL string, emphasized) and carry the currency CODE as a muted
   * suffix — amounts are quoted in codes, not display names.
   */
  it('renders the amount via the shared money treatment with the code suffix', () => {
    configure('9001', of(refundRow({ currency: { id: 1, code: 'EGP', symbol: 'E£' } })));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.app-money')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '220.10 EGP',
    );
    expect(host.querySelector('.app-money__currency')?.textContent).toBe('EGP');
    expect(fixture.componentInstance.currencyCode(refundRow())).toBeNull();
    expect(fixture.componentInstance.currencyCode(refundRow({ currency_id: 77 }))).toBeNull();
  });

  it('renders readable order, payment and invoice facts instead of raw ids', () => {
    configure('9001', of(refundRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('ORD-2026-000367');
    expect(host.textContent).toContain('INV-2026-000512');
    // Gateway label comes from the generated enum map, never the raw value.
    expect(host.textContent).toContain('payments.provider.bankTransfer');
    expect(host.textContent).not.toContain('bank_transfer');
    expect(host.textContent).toContain('txn-9f3a');
    expect(
      host.querySelector('app-entity-link[type="payment"] .app-entity-label > bdi')?.textContent,
    ).toBe('txn-9f3a');
    // The order id survives only as the muted secondary reference of the
    // shared readable name treatment — readable number first.
    expect(host.textContent).not.toContain('#367');
  });

  it('links the invoice by its own id and degrades to the dash when there is none', () => {
    configure('9001', of(refundRow({ invoice: null })));
    const host = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;

    // `orders.invoice_id` is nullable — no invoice is a real state.
    expect(component.invoiceName(refundRow({ invoice: null }))).toBeNull();
    expect(host.querySelector('a[href="/invoices/null"]')).toBeNull();
    expect(host.textContent).toContain('refunds.emptyValue');
  });

  it('prefers the embedded tenant name over the lookup and the code', () => {
    configure('9001', of(refundRow()));
    const component = fixture.componentInstance;

    expect(component.tenantName(refundRow())).toBe('Northwind Retail');
    expect(component.subtitle()).toBe('Northwind Retail');
    expect(component.tenantName(refundRow({ tenant: { id: 4, name: null, code: 'NWR' } }))).toBe(
      'NWR',
    );
    expect(component.tenantName(refundRow({ tenant: undefined }))).toBe('#4');
  });

  it('renders the customer and vendor facts only when the keys are present', () => {
    configure('9001', of(refundRow()));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Layla Hassan');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Cairo Crafts');

    // A platform-owned order has no vendor — the fact disappears, no "#null".
    TestBed.resetTestingModule();
    configure('9001', of(refundRow({ vendor: null, user: null })));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('refunds.columns.vendor');
    expect(host.textContent).not.toContain('refunds.columns.customer');
  });

  /** Actors prefer the payload name; the translated kind covers a nameless one. */
  it('prefers the actor name but keeps the kind fallback for nameless actors', () => {
    configure('9001', of(refundRow()));
    const component = fixture.componentInstance;

    expect(component.actorReference({ type: 'admin', id: 7, name: 'Mona Fahmy' })!.name).toBe(
      'Mona Fahmy',
    );
    expect(component.actorReference({ type: 'admin', id: 7 })!.name).toBe('refunds.actors.admin');
    expect(component.actorReference(null)).toBeNull();
  });

  it('keeps refund lines in their tab, using product names without internal ids', () => {
    configure('9001', of(refundRow()), 'items');
    const host = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;

    expect(host.textContent).toContain('Hand-woven rug');
    expect(component.itemMeta(refundRow().items![0]!)).toBe('Large / Indigo · RUG-L-IND');
    // Snapshot missing (pre-backfill row) → `null` name, and the shared label
    // primitive renders the muted `#19` as the documented fallback.
    expect(
      component.itemLabel({ order_item_id: 19, quantity: 1, amount: '1.00', tax_amount: '0.00' }),
    ).toBeNull();
    expect(host.textContent).not.toContain('#19');
  });
});

function refundRow(overrides: Partial<Refund> = {}): Refund {
  return {
    id: 9001,
    tenant_id: 4,
    order_id: 367,
    payment_id: 173,
    amount: '220.10',
    currency_id: 1,
    status: RefundStatus.SUCCEEDED,
    status_label: 'refund::app.refund-status.succeeded',
    destination: RefundDestination.ORIGINAL_PAYMENT,
    destination_label: 'refund::app.refund-destination.original-payment',
    reason: 'Customer returned the goods',
    provider_refund_id: 'SEED-REF-1',
    initiated_by: null,
    settled_at: '2026-08-02T10:04:11.000000Z',
    settled_by: null,
    failure_reason: null,
    withdrawn_at: null,
    withdrawn_by: null,
    tenant: { id: 4, name: 'Northwind Retail', code: 'NWR' },
    order: { id: 367, order_number: 'ORD-2026-000367' },
    invoice: { id: 512, invoice_number: 'INV-2026-000512' },
    user: { id: 88, name: 'Layla Hassan', email: 'layla@example.test' },
    vendor: { id: 21, name: 'Cairo Crafts', slug: 'cairo-crafts' },
    payment: {
      id: 173,
      provider: PaymentGatewayProvider.BANK_TRANSFER,
      provider_transaction_id: 'txn-9f3a',
    },
    items: [
      {
        order_item_id: 19,
        quantity: 2,
        amount: '220.10',
        tax_amount: '0.00',
        product_id: 640,
        product_name: 'Hand-woven rug',
        variant_name: 'Large / Indigo',
        sku: 'RUG-L-IND',
      },
    ],
    status_history: [
      {
        from_status: RefundStatus.PENDING,
        to_status: RefundStatus.SUCCEEDED,
        comment: 'Seed: refund settled',
        changed_by: null,
        created_at: '2026-08-02T10:04:11.000000Z',
      },
      {
        from_status: null,
        to_status: RefundStatus.PENDING,
        comment: 'Refund requested',
        changed_by: null,
        created_at: '2026-08-01T10:03:58.000000Z',
      },
    ],
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
    ...overrides,
  };
}
