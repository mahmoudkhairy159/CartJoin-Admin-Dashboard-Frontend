import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import { ReturnRequest } from '@domain/models/return.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReturnsApiService } from '../../services/returns-api.service';
import { ReturnListComponent } from './return-list.component';

describe('ReturnListComponent', () => {
  let fixture: ComponentFixture<ReturnListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  function configure(providers: unknown[] = [], rows: readonly ReturnRequest[] = [returnRow()]) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page(rows))) };

    return TestBed.configureTestingModule({
      imports: [ReturnListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ReturnsApiService, useValue: api },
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
        ...(providers as never[]),
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    fixture = TestBed.createComponent(ReturnListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** The controller honours `per_page` (clamped allow-list), and nothing is sortable. */
  it('declares the server-honoured page sizes and no sortable columns', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('sortState' in fixture.componentInstance).toBe(false);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  /** Read-only surface: no create route, no mutation, so no CTA anywhere. */
  it('renders no create control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-return"]')).toBeNull();
    expect(host.textContent).not.toContain('returns.actions.create');
  });

  it('resolves the owning tenant name from the cached lookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
  });

  it('renders the return number, refund method and a view action', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('T4-RTN-202608-0007');
    expect(host.textContent).toContain('returns.refundMethod.originalPayment');
    expect(fixture.componentInstance.columns().at(-1)).toEqual({
      key: 'actions',
      header: 'table.columns.actions',
      align: 'end',
    });
    expect(host.querySelector('.tagus-mat-table--compact')).not.toBeNull();
    expect(host.querySelector('.return-list__view-action')).not.toBeNull();
  });

  it('links the detail route for a row', () => {
    expect(fixture.componentInstance.detailLink(returnRow())).toEqual(['/returns', 3312]);
  });

  /** No money/amount column — Returns carries no monetary field anywhere. */
  it('never renders an amount column', () => {
    expect(fixture.componentInstance.columns().some((column) => column.key === 'amount')).toBe(
      false,
    );
  });

  /**
   * The "Tenant" and "Order" columns reference distinct entities. Each
   * `app-data-table` cell wraps in exactly one `app-entity-link` — a
   * cell template must never add a second anchor (CLAUDE.md: no nested
   * anchors).
   */
  describe('referenced cells emit a single anchor', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['returns.show', 'orders.show', 'tenants.show']);
      fixture = TestBed.createComponent(ReturnListComponent);
      fixture.detectChanges();
    });

    it('links the order cell once, to the order', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-order_id')!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/orders/9001');
      // No `order` embed on this row → the shared muted `#id` fallback.
      expect(anchors[0]!.textContent).toContain('#9001');
    });

    /** The list payload now embeds the order summary — the number leads. */
    it('renders the order number when the list row embeds the order', () => {
      TestBed.resetTestingModule();
      configure(
        [],
        [
          returnRow({
            order: {
              id: 9001,
              order_number: 'T4-ORD-202608-0031',
              status: null,
              payment_status: null,
              shipping_status: null,
              grand_total: '480.00',
              refunded_total: '0.00',
              placed_at: null,
              paid_at: null,
            },
            tenant: { id: 4, name: 'Nile Retail', code: 'NILE' },
          }),
        ],
      );
      signInWith(['returns.show', 'orders.show', 'tenants.show']);
      fixture = TestBed.createComponent(ReturnListComponent);
      fixture.detectChanges();

      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-order_id')!;
      expect(cell.textContent).toContain('T4-ORD-202608-0031');
      expect(cell.querySelector('a')!.getAttribute('href')).toBe('/orders/9001');
      // The tenant column prefers the embedded name over the cached lookup.
      const tenantCell = (fixture.nativeElement as HTMLElement).querySelector(
        'td.mat-column-tenant_name',
      )!;
      expect(tenantCell.textContent).toContain('Nile Retail');
    });

    it('links the tenant cell once, to the tenant', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector(
        'td.mat-column-tenant_name',
      )!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/tenants/4');
    });

    it('keeps the actions eye pointing at the return detail', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-actions')!;
      expect(cell.querySelector('a')!.getAttribute('href')).toBe('/returns/3312');
    });
  });

  /** `RELATED_LIST_SCOPE` fixes the parent scope and hides its own filter control. */
  describe('embedded as a related tab', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure([{ provide: RELATED_LIST_SCOPE, useValue: { orderId: 9001 } }]);
      fixture = TestBed.createComponent(ReturnListComponent);
      fixture.detectChanges();
    });

    it('sends the fixed scope on every fetch', async () => {
      await fixture.whenStable();
      expect(api.listRecords.mock.calls[0]![0].orderId).toBe(9001);
    });
  });
});

function page(items: readonly ReturnRequest[]) {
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
    approved_by_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
    approved_by_id: 3,
    approved_at: '2026-08-05T09:12:00.000000Z',
    rejected_at: null,
    rejection_reason: null,
    received_at: null,
    restocked_at: null,
    refunded_at: null,
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
    ...overrides,
  };
}
