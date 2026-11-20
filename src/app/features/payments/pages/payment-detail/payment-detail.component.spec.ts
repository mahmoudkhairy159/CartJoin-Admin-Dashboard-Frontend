import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { PaymentIntentStatus } from '@domain/enums/payment-intent-status';
import { RefundStatus } from '@domain/enums/refund-status';
import { Payment } from '@domain/models/payment.model';
import { PAYMENT_PERMISSIONS } from '../../payments.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentsApiService } from '../../services/payments-api.service';
import { PaymentDetailComponent } from './payment-detail.component';

describe('PaymentDetailComponent', () => {
  let fixture: ComponentFixture<PaymentDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  function configure(id: string, response: Observable<Payment | never>) {
    api = { show: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [PaymentDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: PaymentsApiService, useValue: api },
        // The settled-orders vendor cell resolves names through the
        // session-cached lookup.
        {
          provide: VendorsApiService,
          useValue: {
            listDropdown: () => of(pageDropdown([{ id: 12, name: 'Nile Electronics' }])),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PaymentDetailComponent);
    fixture.detectChanges();
  }

  it('renders the show response into the overview facts', () => {
    configure('9001', of(paymentRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host.textContent).toContain('SEED-TXN-1');
    expect(host.textContent).toContain('440.20');
    expect(host.textContent).toContain('SEED-034-004');
  });

  it('links the readable transaction and umbrella invoice in the header', () => {
    configure('9002', of(invoiceLevelRow()));
    signInWith([PAYMENT_PERMISSIONS.show, INVOICE_PERMISSIONS.show]);
    fixture.detectChanges();
    const header = (fixture.nativeElement as HTMLElement).querySelector('app-detail-header');

    expect(header?.querySelector('a[href="/payments/9002"]')?.textContent).toContain('SEED-TXN-1');
    expect(header?.querySelector('a[href="/invoices/88"]')?.textContent).toContain('INV-2026-0042');
    expect(header?.querySelector('a[href^="/orders/"]')).toBeNull();
  });

  it('keeps missing payment, order and refund names as quiet references and uses the currency code', () => {
    configure(
      '9001',
      of({
        ...enrichedRow(),
        provider_transaction_id: ' ',
        order: null,
        invoice_id: 88,
        invoice: { id: 88, invoice_number: 'INV-2026-0042' },
        currency: { id: 1, name: '', code: 'EGP', symbol: null },
      }),
    );
    signInWith([PAYMENT_PERMISSIONS.show, ORDER_PERMISSIONS.show]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(
      host.querySelector('app-detail-header a[href="/payments/9001"] .app-entity-label__id')
        ?.textContent,
    ).toBe('#9001');
    expect(
      host.querySelector('app-detail-header a[href="/orders/367"] .app-reference--muted')
        ?.textContent,
    ).toBe('#367');
    expect(
      host.querySelector('[data-testid="payment-overview-refunds"] .app-entity-label__id')
        ?.textContent,
    ).toBe('#21');
    expect(fixture.componentInstance.currencyName(fixture.componentInstance.record()!)).toBe('EGP');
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

  /**
   * Constraint: `findOrFail`'s ModelNotFoundException surfaces as 500 on this
   * guard today — it means "no such payment" and must render not-found too.
   */
  it('renders not-found for 500 as well', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure(
      '404',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('navigates back to the payments list', () => {
    configure('9001', of(paymentRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/payments']);
  });

  it('maps the provider enum to its label map entry', () => {
    configure('9001', of(paymentRow()));
    expect(fixture.componentInstance.providerLabel(paymentRow())).toBe('payments.provider.paymob');
  });

  it('links the owning order and offers its related tabs when order_id is set', () => {
    configure('9001', of(paymentRow()));
    expect(fixture.componentInstance.subtitle()).toBe('SEED-034-004');
    expect(fixture.componentInstance.isInvoiceLevel(paymentRow())).toBe(false);
    expect(fixture.componentInstance.relatedTabs().length).toBeGreaterThan(0);
  });

  /**
   * 079-multi-vendor-checkout — a checkout payment charges the umbrella invoice
   * and leaves `payments.order_id` NULL. PAY-OPEN-1 is **closed**: `invoice_id`
   * and `invoice.invoice_number` are serialized, so the invoice is a real link
   * while the Order fact keeps its labelled (never `#null`) branch.
   */
  describe('invoice-level payment (order_id null)', () => {
    it('renders the invoice-level label instead of a broken order link', () => {
      configure('9002', of(invoiceLevelRow()));
      const host = fixture.nativeElement as HTMLElement;

      expect(fixture.componentInstance.status()).toBe('ready');
      expect(host.textContent).toContain('payments.invoiceLevel');
      expect(host.textContent).not.toContain('#null');
      expect(host.querySelector('a[href="/orders/null"]')).toBeNull();
      expect(host.querySelector('.payment-detail__invoice-level')?.getAttribute('title')).toBe(
        'payments.invoiceLevelHint',
      );
    });

    /**
     * `app-entity-link` degrades to plain text without the destination's show
     * permission (the stub session grants none), so the assertion is on the
     * readable invoice NUMBER — never `#null` and never the bare id.
     */
    it('names the umbrella invoice by its number', () => {
      configure('9002', of(invoiceLevelRow()));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.textContent).toContain('INV-2026-0042');
      expect(host.textContent).not.toContain('#88');
    });

    /**
     * The regression this page existed with: an invoice-level payment got
     * `relatedDetailTabs('order', null)` and therefore NO tabs at all. The
     * payment-scoped Refunds list is always reachable now.
     */
    it('still offers the payment-scoped refunds tab with no owning order', () => {
      configure('9002', of(invoiceLevelRow()));

      expect(fixture.componentInstance.subtitle()).toBe('INV-2026-0042');
      expect(fixture.componentInstance.orderNumber(invoiceLevelRow())).toBe(
        'payments.invoiceLevel',
      );
      const tabIds = fixture.componentInstance.relatedTabs().map((tab) => tab.id);
      expect(tabIds).toContain('refunds');
    });
  });

  describe('enriched overview', () => {
    it('renders the KPI row from string money and stringified counts', () => {
      configure('9001', of(enrichedRow()));
      const host = fixture.nativeElement as HTMLElement;
      const kpis = host.querySelector('[data-testid="payment-detail-kpis"]');

      expect(kpis).not.toBeNull();
      // Charged / refunded / net are concatenated strings — never arithmetic.
      expect(kpis?.textContent).toContain('440.20 EGP');
      expect(kpis?.textContent).toContain('40.20 EGP');
      expect(kpis?.textContent).toContain('400.00 EGP');
      expect(kpis?.textContent).toContain('2');
    });

    /**
     * Billing-hardening (audit F3): "Refunded" must count **settled** refunds
     * only — the same figure `net_amount` subtracts — so the two KPIs
     * reconcile even when pending/failed legs are embedded. `refunds_total`
     * sums every leg and must never win the money tile again; the outstanding
     * legs are shown as labelled counts instead.
     */
    describe('refunded KPI counts settled refunds only', () => {
      function rowWithOutstandingLegs(): Payment {
        return {
          ...enrichedRow(),
          refunded_amount: '40.20',
          refunds_total: '340.20',
          refunds: [
            {
              id: 21,
              status: RefundStatus.SUCCEEDED,
              amount: '20.10',
              currency_id: 1,
              created_at: '2026-08-03T09:00:00.000000Z',
            },
            {
              id: 20,
              status: RefundStatus.SUCCEEDED,
              amount: '20.10',
              currency_id: 1,
              created_at: '2026-08-02T09:00:00.000000Z',
            },
            {
              id: 22,
              status: RefundStatus.PENDING,
              amount: '200.00',
              currency_id: 1,
              created_at: '2026-08-04T09:00:00.000000Z',
            },
            {
              id: 23,
              status: RefundStatus.FAILED,
              amount: '100.00',
              currency_id: 1,
              created_at: '2026-08-05T09:00:00.000000Z',
            },
          ],
          refunds_count: 4,
          net_amount: '400.00',
        };
      }

      it('prefers the settled refunded_amount over the all-legs refunds_total', () => {
        configure('9005', of(rowWithOutstandingLegs()));
        const kpis = (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="payment-detail-kpis"]',
        )!;

        expect(kpis.textContent).toContain('40.20 EGP');
        expect(kpis.textContent).not.toContain('340.20');
        // Net retained reconciles with the refunded figure: 440.20 − 40.20.
        expect(kpis.textContent).toContain('400.00 EGP');
        expect(fixture.componentInstance.refundedTotal(rowWithOutstandingLegs())).toBe('40.20 EGP');
      });

      it('labels the pending and failed refund legs separately as counts', () => {
        configure('9005', of(rowWithOutstandingLegs()));
        const host = fixture.nativeElement as HTMLElement;
        const breakdown = host.querySelector('[data-testid="payment-refund-breakdown"]');

        expect(breakdown?.textContent).toContain('payments.detail.refunds.pendingCount');
        expect(breakdown?.textContent).toContain('payments.detail.refunds.failedCount');
        expect(fixture.componentInstance.pendingRefundCount(rowWithOutstandingLegs())).toBe(1);
        expect(fixture.componentInstance.failedRefundCount(rowWithOutstandingLegs())).toBe(1);
      });

      it('omits the breakdown when every embedded refund has settled', () => {
        configure('9001', of(enrichedRow()));

        expect(
          (fixture.nativeElement as HTMLElement).querySelector(
            '[data-testid="payment-refund-breakdown"]',
          ),
        ).toBeNull();
        expect(fixture.componentInstance.pendingRefundCount(enrichedRow())).toBe(0);
        expect(fixture.componentInstance.failedRefundCount(enrichedRow())).toBe(0);
      });

      it('quotes the payment currency on the embedded refund amounts', () => {
        configure('9001', of(enrichedRow()));
        const host = fixture.nativeElement as HTMLElement;

        expect(
          host.querySelector('[data-testid="payment-overview-refunds"]')?.textContent,
        ).toContain('20.10 EGP');
      });
    });

    it('chips the expired payment status from the generated enum', () => {
      configure('9006', of({ ...paymentRow(), status: PaymentPaymentStatus.EXPIRED }));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.textContent).toContain('payments.status.expired');
    });

    it('prefers the embedded tenant name over the session lookup', () => {
      configure('9001', of(enrichedRow()));
      expect(fixture.componentInstance.tenantName(enrichedRow())).toBe('Acme Marketplace');
    });

    it('names the payment intent and chips its status, but never links it', () => {
      configure('9001', of(enrichedRow()));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.textContent).toContain('pi_abc123');
      expect(host.textContent).toContain('payments.intentStatus.succeeded');
      expect(host.querySelector('a[href^="/payment-intents"]')).toBeNull();
    });

    /** The raw PHP FQCN must never reach the screen. */
    it('reduces the confirmed-by morph to a known actor kind', () => {
      configure('9001', of(enrichedRow()));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.textContent).toContain('Root Admin');
      expect(host.textContent).not.toContain('Modules\\Admin');
      expect(fixture.componentInstance.actorType(enrichedRow().confirmed_by)).toBe('admin');
    });

    it('falls back to a neutral kind label for a nameless actor', () => {
      configure('9001', of(enrichedRow()));
      expect(
        fixture.componentInstance.actorLabel({
          type: 'Modules\\Admin\\App\\Models\\Admin',
          id: 12,
          name: null,
        }),
      ).toBe('payments.actors.admin #12');
      expect(
        fixture.componentInstance.actorLabel({ type: 'Modules\\Odd\\Thing', id: 3, name: null }),
      ).toBe('payments.actors.unknown #3');
    });

    it('renders the metadata viewer when metadata has content', () => {
      configure('9001', of(enrichedRow()));
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="payment-detail-metadata"]',
        ),
      ).not.toBeNull();
    });

    it('omits the metadata viewer for an empty payload', () => {
      configure('9003', of({ ...enrichedRow(), id: 9003, metadata: {} }));
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="payment-detail-metadata"]',
        ),
      ).toBeNull();
    });

    it('lists the settled orders and the embedded refunds in the overview', () => {
      configure('9001', of(enrichedRow()));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('[data-testid="payment-overview-settled-orders"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="payment-overview-refunds"]')).not.toBeNull();
      expect(host.textContent).toContain('SEED-034-004');
      expect(host.textContent).toContain('orders.status.delivered');
      expect(host.textContent).toContain('refunds.status.succeeded');
      // DECIMAL strings rendered verbatim.
      expect(host.textContent).toContain('20.10');
    });

    it('exposes a settled-orders tab carrying the row count', () => {
      configure('9001', of(enrichedRow()));
      const settled = fixture.componentInstance.tabs().find((tab) => tab.id === 'settled-orders');

      expect(settled?.count).toBe(1);
    });

    /** Settled rows carry only `vendor_id`; the lookup supplies the name. */
    it('resolves the settled-order vendor name through the session lookup', async () => {
      configure(
        '9001',
        of({
          ...enrichedRow(),
          affected_orders: [{ ...enrichedRow().affected_orders![0]!, vendor_id: 12 }],
        }),
      );
      await fixture.whenStable();
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      expect(host.textContent).toContain('Nile Electronics');
      expect(host.textContent).not.toContain('#12');
    });

    it('degrades to safe defaults when the show-only keys are absent', () => {
      configure('9004', of(paymentRow()));

      expect(fixture.componentInstance.status()).toBe('ready');
      expect(fixture.componentInstance.affectedOrders()).toEqual([]);
      expect(fixture.componentInstance.refunds()).toEqual([]);
      expect(fixture.componentInstance.refundCount(paymentRow())).toBe('0');
      // No `net_amount` on the wire → the gross figure, still a string.
      expect(fixture.componentInstance.netAmount(paymentRow())).toBe('440.20 EGP');
    });
  });
});

function pageDropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function paymentRow(): Payment {
  return {
    id: 9001,
    tenant_id: 4,
    order_id: 367,
    payment_intent_id: null,
    provider: PaymentGatewayProvider.PAYMOB,
    provider_transaction_id: 'SEED-TXN-1',
    amount: '440.20',
    currency_id: 1,
    currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'ج.م' },
    status: PaymentPaymentStatus.PAID,
    refunded_amount: '0.00',
    paid_at: '2026-08-01T12:04:11.000000Z',
    refunded_at: null,
    metadata: null,
    has_proof: false,
    order: { id: 367, order_number: 'SEED-034-004', user_id: 37 },
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
  };
}

/**
 * Checkout-originated payment: `order_id` NULL, no `order` embed — but the
 * umbrella invoice IS named and linkable (PAY-OPEN-1 closed).
 */
function invoiceLevelRow(): Payment {
  return {
    ...paymentRow(),
    id: 9002,
    order_id: null,
    order: null,
    invoice_id: 88,
    invoice: { id: 88, invoice_number: 'INV-2026-0042' },
  };
}

/** The full `PaymentDetailResource` shape the show endpoint now returns. */
function enrichedRow(): Payment {
  return {
    ...paymentRow(),
    refunded_amount: '40.20',
    metadata: { gateway: 'paymob', attempt: 2 },
    tenant: { id: 4, name: 'Acme Marketplace', code: 'ACME' },
    payment_intent: {
      id: 55,
      provider: PaymentGatewayProvider.PAYMOB,
      provider_intent_id: 'pi_abc123',
      status: PaymentIntentStatus.SUCCEEDED,
      amount: '440.20',
      currency_id: 1,
      expires_at: '2026-08-01T13:00:00.000000Z',
    },
    confirmed_by: { type: 'Modules\\Admin\\App\\Models\\Admin', id: 1, name: 'Root Admin' },
    refunds: [
      {
        id: 21,
        status: RefundStatus.SUCCEEDED,
        amount: '20.10',
        currency_id: 1,
        created_at: '2026-08-03T09:00:00.000000Z',
      },
      {
        id: 20,
        status: RefundStatus.SUCCEEDED,
        amount: '20.10',
        currency_id: 1,
        created_at: '2026-08-02T09:00:00.000000Z',
      },
    ],
    refunds_count: 2,
    refunds_total: '40.20',
    affected_orders: [
      {
        id: 367,
        order_number: 'SEED-034-004',
        status: OrderStatus.DELIVERED,
        payment_status: OrderPaymentStatus.PAID,
        grand_total: '440.20',
        vendor_id: null,
      },
    ],
    affected_order_ids: [367],
    net_amount: '400.00',
  };
}
