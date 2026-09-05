import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';
import { ReturnRequest } from '@domain/models/return.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReturnsApiService } from '../../services/returns-api.service';
import { ReturnDetailComponent } from './return-detail.component';

describe('ReturnDetailComponent', () => {
  let fixture: ComponentFixture<ReturnDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  function configure(id: string, response: Observable<ReturnRequest | never>) {
    api = { show: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [ReturnDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: ReturnsApiService, useValue: api },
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

    fixture = TestBed.createComponent(ReturnDetailComponent);
    fixture.detectChanges();
  }

  it('renders the show response: summary facts from one call', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host.textContent).toContain('T4-RTN-202608-0007');
    expect(host.textContent).toContain('returns.detail.tabs.items');
  });

  it('sorts the status history newest-first', () => {
    configure('3312', of(returnRow()));
    const history = fixture.componentInstance.history();
    expect(history.length).toBe(2);
    expect(history[0]!.to_status).toBe(ReturnStatus.APPROVED);
    expect(history[1]!.to_status).toBe(ReturnStatus.PENDING);
  });

  it('renders a neutral not-found state for a bare-message 404 — never a logout', async () => {
    const error = { statusCode: 404, message: 'Return not found.' } as ApiError;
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

  it('navigates back to the returns list', () => {
    configure('3312', of(returnRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/returns']);
  });

  it('renders the approver actor summary', () => {
    configure(
      '3312',
      of(
        returnRow({
          approved_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
          approved_by_id: 3,
        }),
      ),
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('returns.actors.tenant_admin #3');
  });

  /**
   * `changed_by_type`/`approved_by_type` can be a raw PHP FQCN (unmapped
   * morph alias); it must never reach the screen verbatim.
   */
  it('never renders a raw actor class name for an unrecognised actor type', () => {
    configure('3312', of(returnRow()));

    const label = fixture.componentInstance.historyActorLabel({
      id: 1,
      from_status: null,
      to_status: ReturnStatus.PENDING,
      comment: null,
      changed_by_type: 'Modules\\Weird\\App\\Models\\Weird',
      changed_by_id: 3,
      created_at: '2026-08-01T10:03:58.000000Z',
    });

    expect(label).not.toContain('Modules\\Weird\\App\\Models\\Weird');
    expect(label).toBe('returns.actors.unknown #3');
  });

  /** `reason` (customer) and `rejection_reason` (tenant) are distinct fields. */
  it('renders reason and rejection_reason in visually distinct slots', () => {
    configure(
      '3312',
      of(
        returnRow({
          reason: 'Item did not fit',
          rejection_reason: 'Item was used',
        }),
      ),
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Item did not fit');
    expect(host.textContent).toContain('Item was used');
    expect(host.textContent).toContain('returns.columns.reason');
    expect(host.textContent).toContain('returns.columns.rejectionReason');
  });

  it('renders no amount/money field anywhere', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('returns.columns.amount');
  });

  /**
   * `items:[]` on show is unusual but must not crash. The items tab is
   * lazily rendered (only the default "overview" tab mounts on load), so
   * this asserts on the resolved signal rather than requiring the tab panel
   * to be in the initial DOM.
   */
  it('renders the empty items state without a create CTA', () => {
    configure('3312', of(returnRow({ items: [] })));
    expect(fixture.componentInstance.items()).toEqual([]);
    expect(fixture.componentInstance.tabs().find((tab) => tab.id === 'items')?.count).toBe(0);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-return"]')).toBeNull();
  });

  /** `shipments:[]` is common — a customer may not have shipped yet. */
  it('renders the empty shipments state, not an error', () => {
    configure('3312', of(returnRow({ shipments: [] })));
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('returns.detail.tabs.shipments');
  });
});

function returnRow(overrides: Partial<ReturnRequest> = {}): ReturnRequest {
  return {
    id: 3312,
    tenant_id: 4,
    order_id: 9001,
    user_id: 118,
    return_number: 'T4-RTN-202608-0007',
    status: ReturnStatus.APPROVED,
    status_label: 'orderreturn::app.returns.status.approved',
    reason: 'Item did not fit',
    notes: null,
    refund_method: ReturnRefundMethod.ORIGINAL_PAYMENT,
    refund_method_label: 'orderreturn::app.returns.refund-method.original-payment',
    approved_by_type: null,
    approved_by_id: null,
    approved_at: '2026-08-05T09:12:00.000000Z',
    rejected_at: null,
    rejection_reason: null,
    received_at: null,
    restocked_at: null,
    refunded_at: null,
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
    items: [
      {
        id: 771,
        order_item_id: 5501,
        variant_id: 77,
        quantity_requested: 2,
        quantity_received: 0,
        condition: ReturnItemCondition.GOOD,
        condition_label: 'Good',
        restock: true,
        vendor_recommendation: VendorReturnRecommendation.APPROVE,
        vendor_recommendation_label: 'Approve',
        inspection_notes: null,
        inspected_at: null,
        restocked_at: null,
      },
    ],
    shipments: [
      {
        id: 22,
        carrier: 'Aramex',
        tracking_number: '123456789',
        tracking_url: 'https://example.test/track/123456789',
        shipped_at: '2026-08-04T20:00:00.000000Z',
        received_at: null,
      },
    ],
    status_history: [
      {
        id: 90,
        from_status: ReturnStatus.PENDING,
        from_status_label: 'Pending',
        to_status: ReturnStatus.APPROVED,
        to_status_label: 'Approved',
        comment: 'Photos accepted',
        changed_by_type: null,
        changed_by_id: null,
        created_at: '2026-08-05T09:12:00.000000Z',
      },
      {
        id: 89,
        from_status: null,
        from_status_label: null,
        to_status: ReturnStatus.PENDING,
        to_status_label: 'Pending',
        comment: 'Return requested',
        changed_by_type: null,
        changed_by_id: null,
        created_at: '2026-08-04T18:40:11.000000Z',
      },
    ],
    ...overrides,
  };
}
