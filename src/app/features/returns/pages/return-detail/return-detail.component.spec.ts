import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import { RefundStatus } from '@domain/enums/refund-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';
import { Refund } from '@domain/models/refund.model';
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

  it('navigates back to the returns list', () => {
    configure('3312', of(returnRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/returns']);
  });

  it('falls back to "kind #id" when the approver relation was not resolved', () => {
    configure(
      '3312',
      of(
        returnRow({
          approved_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
          approved_by_id: 3,
          approved_by: null,
        }),
      ),
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('returns.actors.tenant_admin #3');
  });

  /** `approved_by.name` is the point of the resolved embed. */
  it('renders the approver real name when the payload resolves it', () => {
    configure(
      '3312',
      of(
        returnRow({
          approved_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
          approved_by_id: 3,
          approved_by: { type: 'tenant_admin', id: 3, name: 'Hala Saeed' },
        }),
      ),
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Hala Saeed');
    expect(host.textContent).not.toContain('Modules\\TenantAdmin');
  });

  /** The bug this screen had: related records rendered as bare ids. */
  it('renders related records by readable label, not raw ids', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('T4-ORD-202608-0031');
    expect(host.textContent).toContain('Nadia Farouk');
    expect(host.textContent).toContain('Cairo Textiles');
    expect(host.textContent).toContain('Nile Retail');
    expect(host.textContent).toContain('EGP');
    // The shared readable name treatment keeps the id as the muted secondary
    // reference — readable name first, `#9001` demoted to meta.
    expect(host.textContent).not.toContain('#9001');
  });

  /** The invoice link was missing entirely; it comes through the order. */
  it('links the umbrella invoice by invoice_number', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('returns.detail.related.invoice');
    expect(host.textContent).toContain('INV-2026-0615');
  });

  it('renders an empty invoice cell when the order predates invoicing', () => {
    configure('3312', of(returnRow({ invoice: null })));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('returns.detail.related.invoice');
    expect(host.textContent).not.toContain('INV-2026-0615');
  });

  /** A null vendor means platform-owned — never an ambiguous dash. */
  it('says "platform-owned" rather than dashing a null vendor', () => {
    configure('3312', of(returnRow({ vendor: null })));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('returns.detail.related.platformOwned');
  });

  it('renders no exchange order when the return produced none', () => {
    configure('3312', of(returnRow()));
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('T4-ORD-202608-0099');
  });

  it('links the exchange order when one exists', () => {
    configure(
      '3312',
      of(
        returnRow({
          exchange_order_id: 9102,
          exchange_order: { id: 9102, order_number: 'T4-ORD-202608-0099' },
        }),
      ),
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('T4-ORD-202608-0099');
  });

  /**
   * The only actually-refunded figures on the screen. They are Refund's, and
   * are rendered verbatim — this feature computes no money.
   */
  it('renders embedded refunds with their verbatim amounts', () => {
    configure('3312', of(returnRow({ refunds: [refundRow()] })));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('240.00');
    expect(fixture.componentInstance.refunds().length).toBe(1);
  });

  /** Order money is the ORDER's, shown in its own labelled card. */
  it('renders the order snapshot separately from the return summary', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="return-order-snapshot"]')).not.toBeNull();
    expect(host.textContent).toContain('returns.detail.orderSnapshot.hint');
    expect(host.textContent).toContain('480.00');
  });

  it('moves every lifecycle timestamp into its own card', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="return-lifecycle"]')).not.toBeNull();
    expect(host.textContent).toContain('returns.columns.restockedAt');
  });

  /** The overview re-projects the three tab templates via ngTemplateOutlet. */
  it('re-projects the items/shipments/timeline sections into the overview', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="return-overview-items"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="return-overview-shipments"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="return-overview-timeline"]')).not.toBeNull();
  });

  /** The order-line snapshot is what makes a return line readable. */
  it('renders the product name and variant meta on a return line', () => {
    configure('3312', of(returnRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Linen shirt');
    expect(host.textContent).toContain('LIN-SHIRT-BL-M');
  });

  /** `line_total` is the ORIGINAL order line amount, never a refund figure. */
  it('renders the order line total verbatim', () => {
    configure('3312', of(returnRow()));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('240.00');
  });

  /** The timeline maps each history row: transition label, tone, note, actor. */
  it('maps the status history onto the shared timeline entries', () => {
    configure(
      '3312',
      of(
        returnRow({
          status_history: [
            {
              id: 91,
              from_status: ReturnStatus.PENDING,
              to_status: ReturnStatus.APPROVED,
              comment: 'Photos accepted',
              changed_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
              changed_by_id: 3,
              changed_by_name: 'Hala Saeed',
              created_at: '2026-08-05T09:12:00.000000Z',
            },
          ],
        }),
      ),
    );

    const entries = fixture.componentInstance.timelineEntries();
    expect(entries.length).toBe(1);
    expect(entries[0]!.label).toContain('returns.status.pending');
    expect(entries[0]!.label).toContain('returns.status.approved');
    expect(entries[0]!.at).toBe('2026-08-05T09:12:00.000000Z');
    expect(entries[0]!.note).toBe('Photos accepted');
    expect(entries[0]!.actor).toEqual({
      id: 3,
      name: 'Hala Saeed',
      type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
    });
  });

  it('resolves the history actor name when the payload carries one', () => {
    configure(
      '3312',
      of(
        returnRow({
          status_history: [
            {
              id: 91,
              from_status: null,
              to_status: ReturnStatus.PENDING,
              comment: null,
              changed_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
              changed_by_id: 3,
              changed_by_name: 'Hala Saeed',
              created_at: '2026-08-01T10:03:58.000000Z',
            },
          ],
        }),
      ),
    );

    expect(fixture.componentInstance.timelineEntries()[0]!.actor?.name).toBe('Hala Saeed');
  });

  /** A nameless actor keeps the translated kind beside the muted id. */
  it('falls back to the actor kind when the history actor has no name', () => {
    configure(
      '3312',
      of(
        returnRow({
          status_history: [
            {
              id: 91,
              from_status: null,
              to_status: ReturnStatus.PENDING,
              comment: null,
              changed_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
              changed_by_id: 3,
              created_at: '2026-08-01T10:03:58.000000Z',
            },
          ],
        }),
      ),
    );

    expect(fixture.componentInstance.timelineEntries()[0]!.actor?.name).toBe(
      'returns.actors.tenant_admin',
    );
  });

  /**
   * `changed_by_type`/`approved_by_type` can be a raw PHP FQCN (unmapped
   * morph alias); it must never reach the screen verbatim.
   */
  it('never renders a raw actor class name for an unrecognised actor type', () => {
    configure(
      '3312',
      of(
        returnRow({
          status_history: [
            {
              id: 91,
              from_status: null,
              to_status: ReturnStatus.PENDING,
              comment: null,
              changed_by_type: 'Modules\\Weird\\App\\Models\\Weird',
              changed_by_id: 3,
              created_at: '2026-08-01T10:03:58.000000Z',
            },
          ],
        }),
      ),
    );

    const actor = fixture.componentInstance.timelineEntries()[0]!.actor;
    expect(JSON.stringify(actor)).not.toContain('Hala');
    expect(actor?.name).toBe('returns.actors.unknown');
    expect(actor?.name).not.toContain('Modules\\Weird\\App\\Models\\Weird');
  });

  /** Return shipments render as one shared table, not bespoke cards. */
  it('renders shipments through the shared data table', () => {
    configure('3312', of(returnRow()));

    expect(fixture.componentInstance.shipmentColumns().map((column) => column.key)).toEqual([
      'id',
      'carrier',
      'tracking',
      'shipped_at',
      'received_at',
    ]);
    const carrier = fixture.componentInstance
      .shipmentColumns()
      .find((column) => column.key === 'carrier')!;
    expect(carrier.cell!(returnRow().shipments![0]!)).toBe('Aramex');
  });

  /**
   * `reason`/`notes` are the CUSTOMER's words and `rejection_reason` is the
   * TENANT's — labelled precisely so neither is mistaken for the other.
   */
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
    expect(host.textContent).toContain('returns.detail.notes.customerReason');
    expect(host.textContent).toContain('returns.detail.notes.tenantRejectionReason');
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

/** `refunds[]` — the Refund module's admin projection, embedded verbatim. */
function refundRow(): Refund {
  return {
    id: 55,
    tenant_id: 4,
    order_id: 9001,
    payment_id: 71,
    amount: '240.00',
    currency_id: 1,
    status: RefundStatus.SUCCEEDED,
    destination: RefundDestination.ORIGINAL_PAYMENT,
    reason: 'Return accepted',
    provider_refund_id: null,
    initiated_by: null,
    settled_at: null,
    settled_by: null,
    failure_reason: null,
    withdrawn_at: null,
    withdrawn_by: null,
    created_at: '2026-08-06T09:00:00.000000Z',
    updated_at: '2026-08-06T09:00:00.000000Z',
  };
}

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
    tenant: { id: 4, name: 'Nile Retail', code: 'NILE' },
    order: {
      id: 9001,
      order_number: 'T4-ORD-202608-0031',
      status: OrderStatus.DELIVERED,
      payment_status: OrderPaymentStatus.PAID,
      shipping_status: ShippingStatus.DELIVERED,
      grand_total: '480.00',
      refunded_total: '0.00',
      placed_at: '2026-08-01T10:00:00.000000Z',
      paid_at: '2026-08-01T10:05:00.000000Z',
    },
    invoice: {
      id: 615,
      invoice_number: 'INV-2026-0615',
      status: InvoiceStatus.PAID,
      grand_total: '480.00',
      issued_at: '2026-08-01T10:06:00.000000Z',
      paid_at: '2026-08-01T10:06:00.000000Z',
    },
    vendor: { id: 12, name: 'Cairo Textiles', slug: 'cairo-textiles' },
    currency: { id: 1, code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
    customer: { id: 118, name: 'Nadia Farouk', email: 'nadia@example.test', phone: '+201000000' },
    exchange_order_id: null,
    exchange_order: null,
    approved_by: null,
    quantity_requested_total: 2,
    quantity_received_total: 0,
    items_count: 1,
    shipments_count: 1,
    status_history_count: 2,
    payments: [],
    refunds: [],
    items: [
      {
        id: 771,
        order_item_id: 5501,
        product_id: 4402,
        product_name: 'Linen shirt',
        variant_name: 'Blue / M',
        sku: 'LIN-SHIRT-BL-M',
        vendor_id: 12,
        image_url: null,
        unit_price: '120.00',
        line_total: '240.00',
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
