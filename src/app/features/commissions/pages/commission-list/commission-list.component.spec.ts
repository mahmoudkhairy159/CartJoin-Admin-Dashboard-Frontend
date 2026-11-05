import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CommissionResolutionSource } from '@domain/enums/commission-resolution-source';
import { CommissionStatus } from '@domain/enums/commission-status';
import { Commission } from '@domain/models/commission.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { CommissionListComponent } from './commission-list.component';

describe('CommissionListComponent', () => {
  let fixture: ComponentFixture<CommissionListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };
  let tenantDropdown: ReturnType<typeof vi.fn>;

  async function configure(rows: readonly Commission[] = [commissionRow()], query = { page: '1' }) {
    const queryParamMap = convertToParamMap(query);
    api = { listRecords: vi.fn(() => of(page(rows))) };
    tenantDropdown = vi.fn(() => of(dropdown([{ id: 4, name: 'Acme Retail' }])));

    await TestBed.configureTestingModule({
      imports: [CommissionListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CommissionsApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: tenantDropdown } },
        { provide: VendorsApiService, useValue: { listDropdown: () => of(dropdown([])) } },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 1, name: 'Egyptian Pound' }])) },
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

  beforeEach(async () => {
    await configure();
    signInWith(['commission.show', 'commission.report']);
    fixture = TestBed.createComponent(CommissionListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /**
   * `CommissionController::index` reads `per_page` explicitly but hardcodes
   * `orderByDesc('created_at')`, so paging is honest and sorting is not offered.
   */
  it('declares the server-honoured page sizes and no sortable columns', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('sortState' in fixture.componentInstance).toBe(false);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  /** Index + show only — no create, no row mutation, no export on this surface. */
  it('renders no create control and no export control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-commission"]')).toBeNull();
    expect(host.querySelector('[data-testid="export-commissions"]')).toBeNull();
    expect(host.textContent).not.toContain('commissions.actions.create');
  });

  /**
   * Constraint 4: no `tenant` object is serialised, so the owning-tenant
   * column resolves from the session-cached `/tenants/list-dropdown` — never a
   * per-row request. The name renders through the shared name+ID link.
   */
  it('resolves the owning tenant from the cached dropdown, not a per-row fetch', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Acme Retail');

    // The claim is "never a per-row request", so assert exactly that: resolving
    // twenty more tenant ids — every one of them a cache miss — must not put a
    // single extra call on the wire. A magic call-count bound would only be
    // asserting this component's current composition.
    const settled = tenantDropdown.mock.calls.length;
    const columns = fixture.componentInstance.columns();
    const resolve = columns.find((column) => column.key === 'tenant_name')!.referenceName!;

    for (let tenantId = 100; tenantId < 120; tenantId += 1) {
      resolve({ ...commissionRow(), tenant_id: tenantId });
    }

    expect(tenantDropdown.mock.calls.length).toBe(settled);
  });

  it('falls back to the muted #id when the cached dropdown has no entry for the tenant', async () => {
    const columns = fixture.componentInstance.columns();
    const resolve = columns.find((column) => column.key === 'tenant_name')!.referenceName!;
    expect(resolve({ ...commissionRow(), tenant_id: 99 })).toBeNull();
  });

  it('leads the vendor cell with the payload name, muted #id when absent', () => {
    const columns = fixture.componentInstance.columns();
    const resolve = columns.find((column) => column.key === 'vendor_id')!.referenceName!;
    expect(resolve({ ...commissionRow(), vendor_name: 'Acme Corp' })).toBe('Acme Corp');
    expect(resolve(commissionRow())).toBeNull();
  });

  it('leads the order cell with the payload order number', () => {
    const columns = fixture.componentInstance.columns();
    const resolve = columns.find((column) => column.key === 'order_id')!.referenceName!;
    expect(resolve({ ...commissionRow(), order_number: 'ORD-2026-0042' })).toBe('ORD-2026-0042');
    expect(resolve(commissionRow())).toBeNull();
  });

  /** Cross-tenant oversight screen: the badge shows whenever `tenantId` is unset. */
  it('shows the all-tenants badge until a tenant filter is applied', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(host.querySelector('[data-testid="commissions-all-tenants"]')).not.toBeNull();
  });

  /** `commissionListParams` drops `search`, so the box would be a dead control. */
  it('renders the filter bar with search disabled', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-filter-bar')).not.toBeNull();
    expect(host.querySelector('.filter-bar__search')).toBeNull();
    expect(host.querySelector('.filter-bar__search-input')).toBeNull();
  });

  /**
   * Constraint 9: `commission_type` is stored in a column of the wrong type and
   * never round-trips. Nothing may read it — `commission_percentage !== null` is
   * the honest percentage-vs-fixed signal.
   */
  it('never branches rendering on commission_type', () => {
    const component = fixture.componentInstance;
    expect(component.percentageLabel(commissionRow())).toBe('10.00');
    // A row claiming to be fixed while carrying a percentage still renders the
    // percentage: the type field is ignored entirely.
    expect(component.percentageLabel({ ...commissionRow(), commission_type: 'fixed' })).toBe(
      '10.00',
    );
    expect(
      component.percentageLabel({
        ...commissionRow(),
        commission_type: 'percentage',
        commission_percentage: null,
      }),
    ).toBe('commissions.fixedRate');

    expect(
      fixture.componentInstance.columns().some((column) => column.key === 'commission_type'),
    ).toBe(false);
  });

  /** Constraint 5: unbounded JSON blobs belong on detail, never in a table cell. */
  it('never renders resolution_trace or base_components as columns', () => {
    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).not.toContain('resolution_trace');
    expect(keys).not.toContain('base_components');
  });

  it('renders the signed money strings verbatim, isolated for RTL', () => {
    const host = fixture.nativeElement as HTMLElement;
    const amount = host.querySelector('.commission-list__amount');
    expect(amount?.textContent?.trim()).toBe('25.00');
    expect(amount?.getAttribute('dir')).toBe('ltr');
  });

  it('links the detail route for a row', () => {
    expect(fixture.componentInstance.detailLink(commissionRow())).toEqual(['/commissions', 91]);
  });

  it('maps an unknown resolution_source to itself rather than a blank cell', () => {
    const component = fixture.componentInstance;
    expect(component.resolutionSourceLabel(commissionRow())).toBe(
      'commissions.resolutionSource.vendorRule',
    );
    expect(
      component.resolutionSourceLabel({ ...commissionRow(), resolution_source: 'mystery_rule' }),
    ).toBe('mystery_rule');
    expect(component.resolutionSourceLabel({ ...commissionRow(), resolution_source: null })).toBe(
      'commissions.emptyValue',
    );
  });

  describe('without the reports permission', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['commission.show']);
      fixture = TestBed.createComponent(CommissionListComponent);
      fixture.detectChanges();
    });

    it('hides the reports entry point', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="commissions-reports-link"]')).toBeNull();
    });
  });
});

function page(items: readonly Commission[]) {
  return {
    items,
    pagination: { total: items.length, per_page: 15, current_page: 1, last_page: 1 },
  };
}

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function commissionRow(): Commission {
  return {
    id: 91,
    tenant_id: 4,
    order_id: 1201,
    order_item_id: 5570,
    vendor_id: 42,
    currency_id: 1,
    gross_amount: '250.00',
    commission_base_amount: '250.00',
    commission_amount: '25.00',
    commission_percentage: '10.00',
    commission_value: '10.00',
    commission_type: 'percentage',
    commission_rule_id: 7,
    resolution_source: CommissionResolutionSource.VENDOR_RULE,
    resolution_trace: { source: 'vendor_rule', rule_id: 7 },
    base_components: { subtotal: '250.00' },
    status: CommissionStatus.AVAILABLE,
    status_label: 'Available',
    settled_at: null,
    created_at: '2026-08-01T10:00:00.000000Z',
  };
}
