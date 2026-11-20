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
import { GiftCardOverviewPage, GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GiftCardOverviewComponent } from './gift-card-overview.component';
import { By } from '@angular/platform-browser';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';

describe('GiftCardOverviewComponent', () => {
  let fixture: ComponentFixture<GiftCardOverviewComponent>;
  let api: { overview: ReturnType<typeof vi.fn> };

  function configure(response: Observable<GiftCardOverviewPage | undefined>) {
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
    TestBed.tick();
    fixture.detectChanges();
  }

  it('loads the first page of the cross-tenant liability report', () => {
    configure(of(page()));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(api.overview).toHaveBeenCalledWith(1, 15, undefined);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(3);
  });

  it('requests subsequent pages with the shared table page size', () => {
    configure(of(page()));
    const instance = fixture.componentInstance;
    instance.applyPage({ page: 2, per_page: 25 });
    expect(api.overview).toHaveBeenLastCalledWith(2, 25, undefined);
  });

  /**
   * `liability` is `SUM(current_balance)` over `DECIMAL(10,2)` — a money string
   * (CLAUDE.md hard rule 6). It reaches the DOM byte-for-byte and is never
   * totalled across rows, which are grouped per currency.
   */
  it('renders liability money strings verbatim', () => {
    configure(of(page()));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('1250.00');
    expect(text).toContain('90.50');
    expect(text).toContain('0.00');
  });

  it('displays the server summary across all pages', () => {
    configure(of(page()));
    const instance = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(instance.summary()).toEqual({ cards: 19, tenants: 3, currencies: 2 });
    expect(
      host.querySelectorAll('[data-testid="gift-card-overview-tiles"] app-stat-card').length,
    ).toBe(3);
  });

  it('uses the global tenant scope without a second scope control', () => {
    configure(of(page()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="gift-card-overview-all-tenants"]')).toBeNull();
  });

  it('links the owning tenant and the currency of each row', () => {
    configure(of(page()));
    const types = fixture.debugElement
      .queryAll(By.directive(EntityLinkComponent))
      .map((link) => (link.componentInstance as EntityLinkComponent).type());
    expect(new Set(types)).toEqual(new Set(['tenant', 'currency']));
  });

  it('renders the empty state when no tenant holds outstanding cards', () => {
    configure(of({ ...page([]), summary: { cards: 0, tenants: 0, currencies: 0 } }));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('giftCards.overview.empty.title');
    expect(fixture.componentInstance.summary()).toEqual({ cards: 0, tenants: 0, currencies: 0 });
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

function page(
  rows: GiftCardLiabilityRow[] = [
    { tenant_id: 4, currency_id: 1, cards: 12, liability: '1250.00' },
    { tenant_id: 4, currency_id: 2, cards: 2, liability: '90.50' },
    { tenant_id: 7, currency_id: 1, cards: 1, liability: '0.00' },
  ],
): GiftCardOverviewPage {
  return {
    rows,
    pagination: {
      total: rows.length ? 21 : 0,
      per_page: 15,
      current_page: 1,
      last_page: 2,
      from: rows.length ? 1 : null,
      to: rows.length || null,
    },
    summary: { cards: 19, tenants: 3, currencies: 2 },
  };
}

function dropdownPage(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}
