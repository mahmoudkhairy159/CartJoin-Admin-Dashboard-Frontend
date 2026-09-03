import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { Payment } from '@domain/models/payment.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PaymentsApiService } from '../../services/payments-api.service';
import { PaymentListComponent } from './payment-list.component';

describe('PaymentListComponent', () => {
  let fixture: ComponentFixture<PaymentListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };
  let router: Router;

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
    router = TestBed.inject(Router);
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
