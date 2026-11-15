import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { InventoryBalance } from '@domain/models/inventory-balance.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InventoryApiService } from '../../services/inventory-api.service';
import { InventoryBalanceListComponent } from './inventory-balance-list.component';

describe('InventoryBalanceListComponent', () => {
  let fixture: ComponentFixture<InventoryBalanceListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  function configure(providers: unknown[] = []) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page([balanceRow()]))) };

    return TestBed.configureTestingModule({
      imports: [InventoryBalanceListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: InventoryApiService, useValue: api },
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
    fixture = TestBed.createComponent(InventoryBalanceListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** Nothing is sortable and the controller only honours a fixed page-size allow-list. */
  it('declares the server-honoured page sizes and no sortable columns', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('sortState' in fixture.componentInstance).toBe(false);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  /** Read-only surface: no create route, no mutation, no detail route — no CTA anywhere. */
  it('renders no create control and no detail link', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-inventory-balance"]')).toBeNull();
    expect(host.textContent).not.toContain('inventoryBalances.actions.create');
    expect(fixture.componentInstance.columns().some((column) => column.key === 'actions')).toBe(
      false,
    );
  });

  /** `InventoryBalanceController::index` now whitelists `search` (INV2-OPEN-2 resolved). */
  it('renders the search box', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('input[type="search"]')).not.toBeNull();
  });

  it('uses SKU and location code when the embedded names are absent', async () => {
    api.listRecords.mockReturnValueOnce(
      of(
        page([
          {
            ...balanceRow(),
            variant_label: { id: 900, product_name: null, sku: 'SKU-900' },
            location_label: { id: 12, name: null, code: 'COUNTER-12' },
          },
        ]),
      ),
    );
    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('td.mat-column-variant_id')?.textContent).toContain('SKU-900');
    expect(host.querySelector('td.mat-column-location_id')?.textContent).toContain('COUNTER-12');
  });

  it('resolves the owning tenant name from the cached lookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme');
  });

  it('renders the quantity columns and a low-stock status chip', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('40');
    expect(host.textContent).toContain('10');
    expect(host.textContent).toContain('30');
    expect(host.querySelector('app-status-chip, .badge')).not.toBeNull();
  });

  /** `is_low_stock` renders with the danger variant — the badge that visually flags low-stock rows. */
  it('highlights a low-stock row with the danger-variant chip', () => {
    expect(fixture.componentInstance.statusVariant(true)).toBe('danger');
    expect(fixture.componentInstance.statusVariant(false)).toBe('neutral');
  });

  /** No money/amount column — quantities are plain integers, never the currency pipe. */
  it('never renders an amount column', () => {
    expect(fixture.componentInstance.columns().some((column) => column.key === 'amount')).toBe(
      false,
    );
  });

  describe('referenced cells emit a single anchor', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['inventory.balances.show', 'tenants.show']);
      fixture = TestBed.createComponent(InventoryBalanceListComponent);
      fixture.detectChanges();
    });

    it('links the tenant cell once, to the tenant', () => {
      const cell = (fixture.nativeElement as HTMLElement).querySelector(
        'td.mat-column-tenant_name',
      )!;
      const anchors = cell.querySelectorAll('a');

      expect(anchors.length).toBe(1);
      expect(anchors[0]!.getAttribute('href')).toBe('/tenants/4');
    });
  });

  /** `RELATED_LIST_SCOPE` fixes the parent scope and hides its own filter control. */
  describe('embedded as a related tab', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure([{ provide: RELATED_LIST_SCOPE, useValue: { tenantId: 4 } }]);
      fixture = TestBed.createComponent(InventoryBalanceListComponent);
      fixture.detectChanges();
    });

    it('sends the fixed scope on every fetch', async () => {
      await fixture.whenStable();
      expect(api.listRecords.mock.calls[0]![0].tenantId).toBe(4);
    });

    it('hides the tenant filter control since the scope is immutable', () => {
      expect(
        fixture.componentInstance.filterDefinitions().some((filter) => filter.key === 'tenantId'),
      ).toBe(false);
    });
  });
});

function page(items: readonly InventoryBalance[]) {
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

function balanceRow(): InventoryBalance {
  return {
    id: 501,
    tenant_id: 4,
    variant_id: 900,
    location_id: 12,
    on_hand: 40,
    reserved: 10,
    available: 30,
    low_stock_threshold: 5,
    is_low_stock: true,
    created_at: '2026-08-04T18:40:11.000000Z',
    updated_at: '2026-08-05T09:12:00.000000Z',
  };
}
