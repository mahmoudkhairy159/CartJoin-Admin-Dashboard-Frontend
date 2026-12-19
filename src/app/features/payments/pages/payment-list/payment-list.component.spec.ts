import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { Payment } from '@domain/models/payment.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentsApiService } from '../../services/payments-api.service';
import { PaymentListComponent } from './payment-list.component';

describe('PaymentListComponent', () => {
  let fixture: ComponentFixture<PaymentListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  function configure(providers: unknown[] = []) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page([paymentRow()]))) };

    return TestBed.configureTestingModule({
      imports: [PaymentListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: PaymentsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 1, name: 'Egyptian Pound' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
        ...(providers as never[]),
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    fixture = TestBed.createComponent(PaymentListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** The controller honours `per_page`, and nothing is sortable. */
  it('declares the server-honoured page sizes and no sortable columns', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('sortState' in fixture.componentInstance).toBe(false);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  /** Read-only surface: no create route, no mutation, so no CTA anywhere. */
  it('renders no create control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-payment"]')).toBeNull();
    expect(host.textContent).not.toContain('payments.actions.create');
  });

  it('resolves the owning tenant name from the cached lookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
  });

  it('renders the embedded order number and currency code with a view action', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('SEED-034-004');
    expect(host.textContent).toContain('EGP');
    expect(fixture.componentInstance.columns().at(-1)).toEqual({
      key: 'actions',
      header: 'table.columns.actions',
      align: 'end',
    });
    expect(host.querySelector('.tagus-mat-table--compact')).not.toBeNull();
    expect(host.querySelector('.payment-list__actions .dot-btn')).not.toBeNull();
    expect(host.querySelector('th.mat-mdc-table-sticky, td.mat-mdc-table-sticky')).toBeNull();
  });

  it('links the detail route for a row', () => {
    const row = paymentRow();
    expect(fixture.componentInstance.detailLink(row)).toEqual(['/payments', 9001]);
  });

  it.each([
    ['allocated_invoice', '40.00', 'payments.orderContext.allocatedAmount'],
    ['shared_invoice', null, 'payments.orderContext.sharedAmount'],
  ] as const)('labels the invoice and order amounts for %s', async (scope, orderAmount, label) => {
    TestBed.resetTestingModule();
    await configureWith({
      ...invoiceLevelRow(),
      order_payment: {
        scope,
        invoice_total: '125.00',
        invoice_amount: '90.00',
        order_amount: orderAmount,
      },
    });
    fixture = TestBed.createComponent(PaymentListComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const amount = host.querySelector('td.mat-column-amount')?.textContent;

    expect(amount).toContain('payments.orderContext.invoiceTotal');
    expect(amount).toContain('125.00');
    expect(amount).toContain('payments.orderContext.invoiceAmount');
    expect(amount).toContain('90.00');
    expect(amount).toContain(label);
    if (orderAmount !== null) expect(amount).toContain(orderAmount);
    expect(host.querySelector('td.mat-column-refunded_amount')?.textContent).toContain(
      'payments.orderContext.invoiceRefunded',
    );
  });

  /**
   * 079-multi-vendor-checkout — a checkout payment charges the umbrella invoice
   * and leaves `payments.order_id` NULL, so `order` is absent too. That is
   * meaningful state, not missing data.
   */
  describe('invoice-level payment (order_id null)', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configureWith(invoiceLevelRow());
      fixture = TestBed.createComponent(PaymentListComponent);
      fixture.detectChanges();
    });

    it('labels the row invoice-level instead of a #null order', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).toContain('payments.invoiceLevel');
      expect(host.textContent).not.toContain('#null');
      expect(fixture.componentInstance.isInvoiceLevel(invoiceLevelRow())).toBe(true);
      expect(fixture.componentInstance.orderNumber(invoiceLevelRow())).toBe(
        'payments.invoiceLevel',
      );
    });

    it('emits no order link and carries the explanatory hint', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('a[href="/orders/null"]')).toBeNull();
      expect(host.querySelector('.payment-list__number')).toBeNull();
      expect(host.querySelector('.payment-list__invoice-level')?.getAttribute('title')).toBe(
        'payments.invoiceLevelHint',
      );
    });

    it('still resolves the order column reference to a null id', () => {
      const column = fixture.componentInstance
        .columns()
        .find((candidate) => candidate.key === 'order_number')!;
      expect(column.reference!(invoiceLevelRow())).toEqual({ type: 'order', id: null });
      expect(column.cell!(invoiceLevelRow())).toBe('payments.invoiceLevel');
    });
  });

  /**
   * The "Order number" column's `reference` targets the ORDER. The cell
   * template also anchored to the payment, which both nested anchors
   * (`<a><a>`, forbidden by CLAUDE.md) and gave one cell two destinations.
   * The payment stays reachable through the actions eye.
   */
  describe('referenced cells emit a single anchor', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configureWith(paymentRow());
      signInWith(['payments.transactions.show', 'orders.show']);
      fixture = TestBed.createComponent(PaymentListComponent);
      fixture.detectChanges();
    });

    it('links the order-number cell once, to the order and not the payment', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector(
        'td.mat-column-order_number',
      )!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/orders/367');
      expect(anchors[0]!.getAttribute('href')).not.toBe('/payments/9001');
    });

    it('keeps the actions eye pointing at the payment detail', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-actions')!;
      expect(cell.querySelector('a')!.getAttribute('href')).toBe('/payments/9001');
    });
  });

  /** Re-configures the bed with a specific row on the first page. */
  async function configureWith(row: Payment) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page([row]))) };

    await TestBed.configureTestingModule({
      imports: [PaymentListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: PaymentsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 1, name: 'Egyptian Pound' }])) },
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
});

function page(items: readonly Payment[]) {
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
 * A checkout-originated payment: `order_id` is NULL and the
 * `order:id,order_number,user_id` eager-load therefore yields nothing.
 * `Admin\PaymentResource` never serializes `invoice_id` (PAY-OPEN-1), so the
 * fixture deliberately has no invoice field to assert against.
 */
function invoiceLevelRow(): Payment {
  return { ...paymentRow(), order_id: null, order: null };
}
