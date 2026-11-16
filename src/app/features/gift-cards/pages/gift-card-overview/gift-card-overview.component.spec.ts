import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { GiftCardLiabilityRow } from '@domain/models/gift-card.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GiftCardOverviewComponent } from './gift-card-overview.component';
import { By } from '@angular/platform-browser';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';

describe('GiftCardOverviewComponent', () => {
  let fixture: ComponentFixture<GiftCardOverviewComponent>;
  let api: { overview: ReturnType<typeof vi.fn> };

  function configure(response: Observable<GiftCardLiabilityRow[] | undefined | never>) {
    api = { overview: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [GiftCardOverviewComponent],
      providers: [
        {
          provide: CurrencyLookupService,
          useValue: {
            codes: () =>
              of(
                new Map([
                  [41, 'EGP'],
                  [1, 'USD'],
                  [2, 'EUR'],
                ]),
              ),
          },
        },
        provideRouter([]),
        provideTranslateStub(),
        { provide: GiftCardsApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
        { provide: CurrenciesApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GiftCardOverviewComponent);
    fixture.detectChanges();
  }

  it('loads the cross-tenant liability report with no arguments at all', () => {
    configure(of(rows()));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(api.overview).toHaveBeenCalledWith();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(3);
  });

  it('renders no paginator, filter-bar or export control', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('mat-paginator')).toBeNull();
    expect(host.querySelector('app-filter-bar')).toBeNull();
    expect(host.querySelector('app-export-button')).toBeNull();
  });

  /**
   * `liability` is `SUM(current_balance)` over `DECIMAL(10,2)` — a money string
   * (CLAUDE.md hard rule 6). It reaches the DOM byte-for-byte and is never
   * totalled across rows, which are grouped per currency.
   */
  it('renders liability money strings verbatim', () => {
    configure(of(rows()));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('1250.00');
    expect(text).toContain('90.50');
    expect(text).toContain('0.00');
  });

  it('rolls up counts — not money — into the stat tiles', () => {
    configure(of(rows()));
    const instance = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(instance.cardCount()).toBe(15);
    expect(instance.tenantCount()).toBe(2);
    expect(instance.currencyCount()).toBe(2);
    expect(
      host.querySelectorAll('[data-testid="gift-card-overview-tiles"] app-stat-card').length,
    ).toBe(3);
  });

  it('omits the tenant scope control — this endpoint has no tenant filter', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="gift-card-overview-all-tenants"]')).toBeNull();
    expect(host.querySelector('mat-select')).toBeNull();
  });

  it('links the owning tenant and the currency of each row', () => {
    configure(of(rows()));
    const types = fixture.debugElement
      .queryAll(By.directive(EntityLinkComponent))
      .map((link) => (link.componentInstance as EntityLinkComponent).type());
    expect(new Set(types)).toEqual(new Set(['tenant', 'currency']));
  });

  it('renders the empty state when no tenant holds outstanding cards', () => {
    configure(of([]));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('giftCards.overview.empty.title');
    expect(host.querySelector('[data-testid="gift-card-overview-tiles"]')).toBeNull();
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
    expect(host.textContent).toContain('giftCards.overview.error.title');

    fixture.componentInstance.retry();
    expect(api.overview).toHaveBeenCalledTimes(2);
  });
});

function rows(): GiftCardLiabilityRow[] {
  return [
    { tenant_id: 4, currency_id: 1, cards: 12, liability: '1250.00' },
    { tenant_id: 4, currency_id: 2, cards: 2, liability: '90.50' },
    { tenant_id: 7, currency_id: 1, cards: 1, liability: '0.00' },
  ];
}

function dropdownPage(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}
