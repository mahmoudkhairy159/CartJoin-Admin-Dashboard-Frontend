import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { RefundStatus } from '@domain/enums/refund-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import { Refund } from '@domain/models/refund.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { RefundsApiService } from '../../services/refunds-api.service';
import { RefundDetailComponent } from './refund-detail.component';

describe('RefundDetailComponent', () => {
  let fixture: ComponentFixture<RefundDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  function configure(id: string, response: Observable<Refund | never>) {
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
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({}) },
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
    // items tab content is rendered both in the overview accordion and the tab
    expect(host.textContent).toContain('refunds.detail.tabs.items');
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
    configure('404', throwError(() => error));
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders not-found for 500 as well', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure('404', throwError(() => error));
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

  /** initiated_by/settled_by/withdrawn_by are fetched but were never rendered. */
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

    expect(host.textContent).toContain('refunds.actors.admin #7');
    expect(host.textContent).toContain('refunds.actors.tenant_admin #8');
    expect(host.textContent).toContain('refunds.actors.vendor_admin #9');
  });

  /**
   * `changed_by.type` can be a raw PHP FQCN (unmapped morph alias); it must
   * never reach the screen verbatim. The timeline tab content is lazily
   * rendered (only the default "overview" tab mounts on load), so this
   * asserts on the label method directly rather than the initial DOM.
   */
  it('never renders a raw actor class name for an unrecognised actor type', () => {
    configure('9001', of(refundRow()));

    const label = fixture.componentInstance.historyActorLabel({
      from_status: null,
      to_status: RefundStatus.PENDING,
      comment: null,
      changed_by: { type: 'Modules\\Weird\\App\\Models\\Weird', id: 3 },
      created_at: '2026-08-01T10:03:58.000000Z',
    });

    expect(label).not.toContain('Modules\\Weird\\App\\Models\\Weird');
    expect(label).toBe('refunds.actors.unknown #3');
  });

  /**
   * `RefundRepository::findGlobal()` loads only `items` + `statusHistory` — no
   * `currency` — so `whenLoaded('currency')` omits the key on this endpoint and
   * `CurrencyLookup` is the only name source here. (The **list** endpoint does
   * embed `currency:id,code,symbol`; the two paths differ on purpose.)
   */
  it('names the currency from CurrencyLookup, with an id fallback', () => {
    configure('9001', of(refundRow()));

    expect(refundRow().currency).toBeUndefined();
    expect(fixture.componentInstance.currencyName(refundRow())).toBe('#1');
    expect(
      fixture.componentInstance.currencyName(refundRow({ currency_id: 77 })),
    ).toBe('#77');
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
    items: [{ order_item_id: 19, quantity: 2, amount: '220.10', tax_amount: '0.00' }],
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
