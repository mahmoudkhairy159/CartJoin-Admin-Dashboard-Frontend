import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { GiftCardReconciliationRow } from '@domain/models/gift-card.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GiftCardReconciliationComponent } from './gift-card-reconciliation.component';
import { By } from '@angular/platform-browser';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';

describe('GiftCardReconciliationComponent', () => {
  let fixture: ComponentFixture<GiftCardReconciliationComponent>;
  let api: { reconciliation: ReturnType<typeof vi.fn> };

  function configure(response: Observable<GiftCardReconciliationRow[] | undefined | never>) {
    api = { reconciliation: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [GiftCardReconciliationComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: GiftCardsApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
        { provide: CurrenciesApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GiftCardReconciliationComponent);
    fixture.detectChanges();
  }

  it('loads the cross-tenant report on open without a tenant parameter', () => {
    configure(of(rows()));

    expect(fixture.componentInstance.status()).toBe('ready');
    // No tenant picked: the request must carry no tenantId at all.
    expect(api.reconciliation).toHaveBeenCalledWith(undefined);
    expect(fixture.componentInstance.rows().length).toBe(4);
  });

  it('renders no paginator or filter-bar — the payload is a bare array', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('mat-paginator')).toBeNull();
    expect(host.querySelector('.mat-mdc-paginator')).toBeNull();
    expect(host.querySelector('app-filter-bar')).toBeNull();
  });

  describe('health grouping', () => {
    it('splits rows into a divergent group and a healthy group, divergent first', () => {
      configure(of(rows()));
      const instance = fixture.componentInstance;

      expect(instance.groups().map((group) => group.health)).toEqual(['divergent', 'healthy']);
      expect(instance.divergentCount()).toBe(3);
      expect(instance.healthyCount()).toBe(1);
      expect(instance.groups()[0]!.rows.length).toBe(3);
      expect(instance.groups()[1]!.rows.length).toBe(1);
    });

    it('treats an empty differences array as healthy and a populated one as divergent', () => {
      configure(of(rows()));
      const instance = fixture.componentInstance;

      expect(instance.healthOf(rows()[0]!)).toBe('divergent');
      expect(instance.healthOf(rows()[3]!)).toBe('healthy');
    });

    it('renders one section per non-empty group', () => {
      configure(of(rows()));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('[data-testid="gift-card-group-divergent"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="gift-card-group-healthy"]')).not.toBeNull();
    });

    it('narrows to a single group through the client-side health filter', () => {
      configure(of(rows()));
      const instance = fixture.componentInstance;

      instance.healthControl.setValue('divergent');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      expect(instance.groups().map((group) => group.health)).toEqual(['divergent']);
      expect(host.querySelector('[data-testid="gift-card-group-healthy"]')).toBeNull();
      // Health stays client-side: picking a state never refetches.
      expect(api.reconciliation).toHaveBeenCalledTimes(1);
    });

    it('hides an empty group rather than rendering a heading over nothing', () => {
      configure(of([rows()[3]!]));
      const host = fixture.nativeElement as HTMLElement;

      expect(fixture.componentInstance.groups().map((group) => group.health)).toEqual(['healthy']);
      expect(host.querySelector('[data-testid="gift-card-group-divergent"]')).toBeNull();
    });
  });

  /**
   * The tenant picker is server-side scope: picking a tenant refetches the
   * report through `?tenantId=`, and the response replaces the rows wholesale.
   */
  it('refetches the report server-side when a tenant is picked', () => {
    configure(of(rows()));
    const instance = fixture.componentInstance;
    const scopedRows = rows().filter((row) => row.tenant_id === 7);

    api.reconciliation.mockClear();
    api.reconciliation.mockImplementation(() => of(scopedRows));

    instance.tenantControl.setValue(7);
    fixture.detectChanges();

    expect(api.reconciliation).toHaveBeenCalledWith(7);
    expect(instance.rows()).toEqual(scopedRows);
    expect(instance.visibleCount()).toBe(1);
    expect(instance.isAllTenants()).toBe(false);
  });

  it('returns to the unscoped report when the picker is cleared', () => {
    configure(of(rows()));
    const instance = fixture.componentInstance;

    instance.tenantControl.setValue(7);
    api.reconciliation.mockClear();

    instance.tenantControl.setValue(null);
    fixture.detectChanges();

    expect(api.reconciliation).toHaveBeenCalledWith(undefined);
    expect(instance.visibleCount()).toBe(4);
    expect(instance.isAllTenants()).toBe(true);
  });

  it('uses one tenant picker without a duplicate scope badge', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="gift-card-reconciliation-all-tenants"]')).toBeNull();
    expect(host.querySelectorAll('[data-testid="gift-card-reconciliation-tenant"]')).toHaveLength(
      1,
    );

    fixture.componentInstance.tenantControl.setValue(4);
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="gift-card-reconciliation-all-tenants"]')).toBeNull();
  });

  describe('difference codes', () => {
    it('translates each known code', () => {
      configure(of(rows()));
      const instance = fixture.componentInstance;

      expect(instance.differenceLabel('cached_balance_diverges_from_ledger')).toBe(
        'giftCards.reconciliation.differences.cached_balance_diverges_from_ledger',
      );
      expect(instance.differenceLabel('active_reservations_exceed_balance')).toBe(
        'giftCards.reconciliation.differences.active_reservations_exceed_balance',
      );
    });

    /**
     * A fifth code added backend-side must still surface: an unknown finding is
     * still a finding, and the row must not vanish or throw.
     */
    it('degrades an unrecognised code to the raw code, keeping the row divergent', () => {
      configure(of(rows()));
      const instance = fixture.componentInstance;
      const host = fixture.nativeElement as HTMLElement;

      expect(instance.differenceLabel('something_new_from_the_backend')).toBe(
        'something_new_from_the_backend',
      );
      expect(instance.healthOf(rows()[2]!)).toBe('divergent');
      expect(host.textContent).toContain('something_new_from_the_backend');
    });
  });

  /**
   * `DECIMAL(10,2)` is a string end-to-end (CLAUDE.md hard rule 6). Trailing
   * zeros and the exact precision the backend sent must reach the DOM intact —
   * a `parseFloat` anywhere would turn `'0.00'` into `0` and `'1250.50'` into a
   * float.
   */
  it('renders every balance money string verbatim', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;
    const text = host.textContent ?? '';

    for (const amount of ['1250.50', '1200.00', '0.00', '49.99', '10.10', '3.00', '0.05']) {
      expect(text).toContain(amount);
    }
  });

  it('shows the masked code and never a raw code or a card detail link', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('****-****-4821');
    // Only tenant and currency references are links; there is no gift-card
    // destination and no reveal endpoint.
    const linkTypes = fixture.debugElement
      .queryAll(By.directive(EntityLinkComponent))
      .map((link) => (link.componentInstance as EntityLinkComponent).type());
    expect(new Set(linkTypes)).toEqual(new Set(['tenant', 'currency']));
  });

  /**
   * A tenant the server reports empty for is a filtered empty state, and
   * clearing the filters re-requests the unscoped report.
   */
  it('renders the filtered empty state for an empty scoped report and restores everything when cleared', () => {
    configure(of(rows()));
    const instance = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    api.reconciliation.mockImplementation(() => of([]));
    instance.tenantControl.setValue(999);
    fixture.detectChanges();
    expect(host.textContent).toContain('giftCards.reconciliation.filteredEmpty.title');

    api.reconciliation.mockImplementation(() => of(rows()));
    instance.clearFilters();
    fixture.detectChanges();
    expect(instance.visibleCount()).toBe(4);
  });

  it('renders the unfiltered empty state when nothing diverges', () => {
    configure(of([]));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('giftCards.reconciliation.empty.title');
    expect(host.textContent).not.toContain('giftCards.reconciliation.filteredEmpty.title');
  });

  it('treats a missing body as an empty report rather than an error', () => {
    configure(of(undefined));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.rows()).toEqual([]);
  });

  it('renders the error state with the API message and retries on demand', () => {
    configure(throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Boom');
    expect(host.textContent).toContain('giftCards.reconciliation.error.title');

    fixture.componentInstance.retry();
    expect(api.reconciliation).toHaveBeenCalledTimes(2);
  });
});

function rows(): GiftCardReconciliationRow[] {
  return [
    {
      tenant_id: 4,
      public_id: 'gc_01HZA',
      masked_code: '****-****-4821',
      currency_id: 1,
      cached_balance: '1250.50',
      ledger_balance: '1200.00',
      active_reserved: '0.00',
      redeemed_ledger: '49.99',
      redeemed_allocated: '49.99',
      restored_ledger: '0.00',
      restored_allocated: '0.00',
      differences: ['cached_balance_diverges_from_ledger'],
    },
    {
      tenant_id: 4,
      public_id: 'gc_01HZB',
      masked_code: '****-****-9002',
      currency_id: 1,
      cached_balance: '10.10',
      ledger_balance: '10.10',
      active_reserved: '25.00',
      redeemed_ledger: '3.00',
      redeemed_allocated: '3.00',
      restored_ledger: '0.05',
      restored_allocated: '0.05',
      differences: ['active_reservations_exceed_balance'],
    },
    {
      tenant_id: 7,
      public_id: 'gc_01HZC',
      masked_code: '****-****-1177',
      currency_id: 2,
      cached_balance: '0.00',
      ledger_balance: '0.00',
      active_reserved: '0.00',
      redeemed_ledger: '0.00',
      redeemed_allocated: '0.00',
      restored_ledger: '0.00',
      restored_allocated: '0.00',
      differences: ['something_new_from_the_backend'],
    },
    {
      tenant_id: 4,
      public_id: 'gc_01HZD',
      masked_code: '****-****-5555',
      currency_id: 1,
      cached_balance: '0.00',
      ledger_balance: '0.00',
      active_reserved: '0.00',
      redeemed_ledger: '0.00',
      redeemed_allocated: '0.00',
      restored_ledger: '0.00',
      restored_allocated: '0.00',
      differences: [],
    },
  ];
}

function dropdownPage(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}
