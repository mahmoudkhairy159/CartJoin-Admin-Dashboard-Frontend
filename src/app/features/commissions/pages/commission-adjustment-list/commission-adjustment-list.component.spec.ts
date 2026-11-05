import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionAdjustment } from '@domain/models/commission.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { CommissionAdjustmentListComponent } from './commission-adjustment-list.component';

describe('CommissionAdjustmentListComponent', () => {
  let fixture: ComponentFixture<CommissionAdjustmentListComponent>;
  let api: { listAdjustments: ReturnType<typeof vi.fn> };
  let tenantDropdown: ReturnType<typeof vi.fn>;

  async function configure(rows: readonly CommissionAdjustment[] = [adjustmentRow()]) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listAdjustments: vi.fn(() => of(page(rows))) };
    tenantDropdown = vi.fn(() => of(dropdown([{ id: 4, name: 'Acme Retail' }])));

    await TestBed.configureTestingModule({
      imports: [CommissionAdjustmentListComponent],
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
    signInWith(['commission.show', 'commission.adjust']);
    fixture = TestBed.createComponent(CommissionAdjustmentListComponent);
    fixture.detectChanges();
  });

  it('requests the adjustment ledger with the URL query', async () => {
    await fixture.whenStable();
    expect(api.listAdjustments).toHaveBeenCalled();
    expect(api.listAdjustments.mock.calls[0]![0].page).toBe(1);
  });

  it('declares the server-honoured page sizes and no sortable columns', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  /** `CommissionAdjustmentFilter::search()` is real here, unlike commissions. */
  it('keeps the free-text search box, which this filter class implements', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.filter-bar__search-input')).not.toBeNull();
  });

  /** Constraint 4: no tenant object is serialised — the cached dropdown resolves it. */
  it('resolves the owning tenant from the cached dropdown, not a per-row fetch', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme Retail');

    // The claim is "never a per-row request", so assert exactly that: resolving
    // twenty more tenant ids — every one of them a cache miss — must not put a
    // single extra call on the wire. A magic call-count bound would only be
    // asserting this component's current composition.
    const settled = tenantDropdown.mock.calls.length;
    const resolve = fixture.componentInstance
      .columns()
      .find((column) => column.key === 'tenant_name')!.referenceName!;

    for (let tenantId = 100; tenantId < 120; tenantId += 1) {
      resolve({ ...adjustmentRow(), tenant_id: tenantId });
    }

    expect(tenantDropdown.mock.calls.length).toBe(settled);
  });

  it('leads the vendor cell with the payload name, muted #id when absent', () => {
    const resolve = fixture.componentInstance
      .columns()
      .find((column) => column.key === 'vendor_id')!.referenceName!;
    expect(resolve({ ...adjustmentRow(), vendor_name: 'Acme Corp' })).toBe('Acme Corp');
    expect(resolve(adjustmentRow())).toBeNull();
  });

  it('shows the all-tenants badge until a tenant filter is applied', () => {
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="commission-adjustments-all-tenants"]',
      ),
    ).not.toBeNull();
  });

  /**
   * Constraint 14: the sign carries the semantics, and the cell is isolated
   * `dir="ltr"` so `-25.00` never renders with a trailing minus under RTL bidi.
   */
  it('renders the signed amount verbatim, isolated and colour-coded by sign', () => {
    const cell = (fixture.nativeElement as HTMLElement).querySelector('.adjustment-list__amount');
    expect(cell?.textContent?.trim()).toBe('-25.00');
    expect(cell?.getAttribute('dir')).toBe('ltr');
    expect(cell?.classList.contains('is-debit')).toBe(true);

    const component = fixture.componentInstance;
    expect(component.amountSign('-25.00')).toBe('debit');
    expect(component.amountSign('25.00')).toBe('credit');
    // Decided textually — `Number('-0.00') < 0` would call this a credit.
    expect(component.amountSign('-0.00')).toBe('zero');
  });

  /** Constraint 10: the raw FQCN must never reach the screen. */
  it('reduces the actor FQCN to a translated label', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Modules\\Admin');
    expect(fixture.componentInstance.actorLabel(adjustmentRow())).toBe(
      'commissions.actors.admin #3',
    );
    expect(
      fixture.componentInstance.actorLabel({
        ...adjustmentRow(),
        actor_type: 'Modules\\Mystery\\App\\Models\\Robot',
        actor_id: null,
      }),
    ).toBe('commissions.actors.unknown');
    expect(
      fixture.componentInstance.actorLabel({
        ...adjustmentRow(),
        actor_type: null,
        actor_id: null,
      }),
    ).toBe('commissions.actors.system');
  });

  it('truncates a long reason but keeps the full text in the cell title', () => {
    const long = 'x'.repeat(200);
    const preview = fixture.componentInstance.reasonPreview({ ...adjustmentRow(), reason: long });
    expect(preview.length).toBeLessThan(long.length);
    expect(preview.endsWith('…')).toBe(true);
    expect(fixture.componentInstance.reasonPreview({ ...adjustmentRow(), reason: null })).toBe(
      'commissions.emptyValue',
    );
  });

  /** Append-only: no show, update or delete route exists for this resource. */
  it('renders no row actions column', () => {
    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).not.toContain('actions');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-actions'),
    ).toBeNull();
  });

  it('links the create form behind commission.adjust', () => {
    expect(fixture.componentInstance.createLink()).toEqual(['/commission-adjustments', 'new']);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="create-commission-adjustment"]',
      ),
    ).not.toBeNull();
  });

  describe('without commission.adjust', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['commission.show']);
      fixture = TestBed.createComponent(CommissionAdjustmentListComponent);
      fixture.detectChanges();
    });

    it('hides the create control', () => {
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="create-commission-adjustment"]',
        ),
      ).toBeNull();
    });
  });
});

function page(items: readonly CommissionAdjustment[]) {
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

function adjustmentRow(): CommissionAdjustment {
  return {
    id: 33,
    tenant_id: 4,
    vendor_id: 42,
    order_id: 1201,
    order_item_id: 5570,
    refund_id: null,
    order_item_commission_id: 91,
    currency_id: 1,
    amount: '-25.00',
    type: CommissionAdjustmentType.GOODWILL,
    type_label: 'Goodwill',
    reason: 'Goodwill credit for late delivery',
    actor_id: 3,
    actor_type: 'Modules\\Admin\\App\\Models\\Admin',
    metadata: { ticket: 'SUP-991' },
    created_at: '2026-08-02T09:12:00.000000Z',
  };
}
