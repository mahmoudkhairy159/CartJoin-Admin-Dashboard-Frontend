import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { RefundStatus } from '@domain/enums/refund-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import { Refund } from '@domain/models/refund.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { RefundsApiService } from '../../services/refunds-api.service';
import { RefundListComponent } from './refund-list.component';

describe('RefundListComponent', () => {
  let fixture: ComponentFixture<RefundListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };
  let router: Router;

  function configure(providers: unknown[] = []) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page([refundRow()]))) };

    return TestBed.configureTestingModule({
      imports: [RefundListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: RefundsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: CurrenciesApiService,
          // Distinct from the row's embedded `code`, so a test can tell which
          // source produced the rendered cell.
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
    fixture = TestBed.createComponent(RefundListComponent);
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
    expect(host.querySelector('[data-testid="create-refund"]')).toBeNull();
    expect(host.textContent).not.toContain('refunds.actions.create');
  });

  /**
   * `listGlobal()` now embeds the owning tenant, so the translated embed wins;
   * the cached `TenantLookup` (and then the plain `code` column) only fills in
   * for a row the API left unloaded.
   */
  it('prefers the embedded tenant name, falling back to the cached lookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Northwind Retail');

    const component = fixture.componentInstance;
    expect(component.tenantName({ ...refundRow(), tenant: undefined })).toBe('Acme');
    expect(
      component.tenantName({
        ...refundRow(),
        tenant_id: 99,
        tenant: { id: 99, name: null, code: 'ZZ' },
      }),
    ).toBe('ZZ');
    expect(component.tenantName({ ...refundRow(), tenant_id: 99, tenant: undefined })).toBe('#99');
  });

  it('renders the amount, destination and currency with a view action', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('220.10');
    expect(host.textContent).toContain('refunds.destination.originalPayment');
    expect(host.textContent).toContain('EGP');
    expect(fixture.componentInstance.columns().at(-1)).toEqual({
      key: 'actions',
      header: 'table.columns.actions',
      align: 'end',
    });
    expect(host.querySelector('.tagus-mat-table--compact')).not.toBeNull();
    expect(host.querySelector('.refund-list__view-action')).not.toBeNull();
    expect(host.querySelector('th.mat-mdc-table-sticky, td.mat-mdc-table-sticky')).toBeNull();
  });

  it('links the detail route for a row', () => {
    expect(fixture.componentInstance.detailLink(refundRow())).toEqual(['/refunds', 9001]);
  });

  /**
   * `listGlobal()` eager-loads `currency:id,code,symbol` and `RefundResource`
   * emits it via `whenLoaded`, so the embedded code wins; `CurrencyLookup`
   * only covers a row the API left unloaded.
   */
  describe('currency cell', () => {
    function currencyColumn() {
      return fixture.componentInstance.columns().find((column) => column.key === 'currency')!;
    }

    it('prefers the embedded code over the cached dropdown name', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).toContain('EGP');
      expect(host.textContent).not.toContain('Egyptian Pound');
      expect(fixture.componentInstance.currencyLabel(refundRow())).toBe('EGP');
      expect(currencyColumn().cell!(refundRow())).toBe('EGP');
    });

    it('falls back to the CurrencyLookup name when the row carries no embed', () => {
      const row = { ...refundRow(), currency: null };
      expect(fixture.componentInstance.currencyLabel(row)).toBe('Egyptian Pound');
      expect(currencyColumn().cell!(row)).toBe('Egyptian Pound');
    });

    it('falls back to the raw id when neither source resolves', () => {
      const row = { ...refundRow(), currency_id: 77, currency: null };
      expect(fixture.componentInstance.currencyLabel(row)).toBe('#77');
      expect(currencyColumn().reference!(row)).toEqual({ type: 'currency', id: 77 });
    });
  });

  /**
   * The "Order number" column's `reference` targets the ORDER. The cell
   * template also anchored to the refund, which both nested anchors
   * (`<a><a>`, forbidden by CLAUDE.md) and gave one cell two destinations.
   * The refund stays reachable through the actions eye.
   */
  describe('referenced cells emit a single anchor', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['refunds.show', 'orders.show']);
      fixture = TestBed.createComponent(RefundListComponent);
      fixture.detectChanges();
    });

    it('links the order cell once, to the order and not the refund', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-order_id')!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/orders/367');
      expect(anchors[0]!.getAttribute('href')).not.toBe('/refunds/9001');
      // Readable order number, not the raw foreign key.
      expect(anchors[0]!.textContent).toContain('ORD-2026-000367');
      expect(anchors[0]!.textContent).not.toContain('#367');
    });

    it('keeps the actions eye pointing at the refund detail', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-actions')!;
      expect(cell.querySelector('a')!.getAttribute('href')).toBe('/refunds/9001');
    });
  });
});

function page(items: readonly Refund[]) {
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

function refundRow(): Refund {
  return {
    id: 9001,
    tenant_id: 4,
    order_id: 367,
    payment_id: 173,
    amount: '220.10',
    currency_id: 1,
    // `RefundRepository::listGlobal()` eager-loads `currency:id,code,symbol`,
    // so list rows carry a code (and deliberately no name).
    currency: { id: 1, code: 'EGP', symbol: 'ج.م' },
    // `listGlobal()` also eager-loads `order:id,order_number` and the owning
    // tenant, so rows carry readable labels instead of bare foreign keys.
    order: { id: 367, order_number: 'ORD-2026-000367' },
    tenant: { id: 4, name: 'Northwind Retail', code: 'NWR' },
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
    items: [],
    status_history: [],
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
  };
}
