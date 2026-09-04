import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { Payment } from '@domain/models/payment.model';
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

  it('renders a neutral not-found state for 404 — never a logout', async () => {
    const error = { statusCode: 404, message: 'Not found' } as ApiError;
    configure('404', throwError(() => error));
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
    configure('404', throwError(() => error));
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
   * and leaves `payments.order_id` NULL. PAY-OPEN-1 means `PaymentResource`
   * omits `invoice_id`, so the invoice cannot be named or linked either: the
   * fact is a label, never a `#null` link.
   */
  describe('invoice-level payment (order_id null)', () => {
    it('renders the invoice-level label instead of a broken order link', () => {
      configure('9002', of(invoiceLevelRow()));
      const host = fixture.nativeElement as HTMLElement;

      expect(fixture.componentInstance.status()).toBe('ready');
      expect(host.textContent).toContain('payments.invoiceLevel');
      expect(host.textContent).not.toContain('#null');
      expect(host.querySelector('a[href="/orders/null"]')).toBeNull();
      expect(
        host.querySelector('.payment-detail__invoice-level')?.getAttribute('title'),
      ).toBe('payments.invoiceLevelHint');
    });

    it('labels the header subtitle and exposes no order-scoped related tabs', () => {
      configure('9002', of(invoiceLevelRow()));
      expect(fixture.componentInstance.subtitle()).toBe('payments.invoiceLevel');
      expect(fixture.componentInstance.orderNumber(invoiceLevelRow())).toBe(
        'payments.invoiceLevel',
      );
      expect(fixture.componentInstance.relatedTabs()).toEqual([]);
    });
  });
});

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

/** Checkout-originated payment: `order_id` NULL, and no `order` embed. */
function invoiceLevelRow(): Payment {
  return { ...paymentRow(), id: 9002, order_id: null, order: null };
}
