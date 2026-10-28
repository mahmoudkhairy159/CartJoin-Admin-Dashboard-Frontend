import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SearchQueryLogApiService } from '../../services/search-query-log-api.service';
import { SearchQueryLogListComponent } from './search-query-log-list.component';

describe('SearchQueryLogListComponent', () => {
  let fixture: ComponentFixture<SearchQueryLogListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };
  let router: Router;

  function configure(rows: readonly SearchQueryLog[] = [queryRow()]) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page(rows))) };

    return TestBed.configureTestingModule({
      imports: [SearchQueryLogListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: SearchQueryLogApiService, useValue: api },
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
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    signInWith(['search-query-log.show']);
    fixture = TestBed.createComponent(SearchQueryLogListComponent);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** The controller honours `per_page`; `getQueryLog()` pins `latest()`. */
  it('declares the server-honoured page sizes and exposes no sort affordance', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('sortState' in fixture.componentInstance).toBe(false);
    expect('applySort' in fixture.componentInstance).toBe(false);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('th.mat-sort-header:not(.mat-sort-header-disabled)').length).toBe(
      0,
    );
    expect(host.querySelector('[data-testid="filter-sort-field"]')).toBeNull();
  });

  it('renders the tenant picker and the date range, and nothing the endpoint lacks', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['tenantId', 'dateRange']);
  });

  /** Read-only, single-endpoint surface: no export, no detail route, no create. */
  it('renders no export, create or row-detail control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.textContent).not.toContain('export.');
    expect(host.querySelector('a[href*="/search-query-log/"]')).toBeNull();
  });

  describe('the zero-results toggle', () => {
    it('writes the presence flag to the URL and resets paging', () => {
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const host = fixture.nativeElement as HTMLElement;

      (host.querySelector('[data-testid="search-log-zero-results"]') as HTMLButtonElement).click();

      expect(navigate).toHaveBeenCalled();
      const params = navigate.mock.calls[0]![1]!.queryParams as Record<string, unknown>;
      // `$request->boolean('zeroResultsOnly')` — carried as the scalar 1.
      expect(params['zeroResultsOnly']).toBe(1);
      expect(params['page']).toBe(1);
    });

    it('clears the flag when toggled off', () => {
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      fixture.componentInstance.query.set({ zeroResultsOnly: 1 });

      fixture.componentInstance.toggleZeroResults();

      const params = navigate.mock.calls[0]![1]!.queryParams as Record<string, unknown>;
      expect(params['zeroResultsOnly']).toBeNull();
    });

    it('reflects the active state for assistive technology', () => {
      fixture.componentInstance.query.set({ zeroResultsOnly: 1 });
      fixture.detectChanges();

      const toggle = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="search-log-zero-results"]',
      );
      expect(toggle?.getAttribute('aria-pressed')).toBe('true');
      expect(toggle?.classList.contains('is-active')).toBe(true);
    });
  });

  describe('untrusted shopper input', () => {
    it('renders an Arabic query inside a bidi-isolated element, escaped', () => {
      const host = fixture.nativeElement as HTMLElement;
      const cell = host.querySelector('bdi.search-log__query');
      expect(cell?.getAttribute('dir')).toBe('auto');
      expect(cell?.textContent?.trim()).toBe('حذاء رياضي');
      // Angular interpolation escapes; markup in a query must never become DOM.
      expect(host.querySelector('script')).toBeNull();
    });

    it('escapes markup in a query rather than interpreting it', () => {
      const chips = fixture.componentInstance.filterChips({
        ...queryRow(),
        filters: { note: '<img src=x onerror=alert(1)>' },
      });
      expect(chips[0]?.value).toBe('<img src=x onerror=alert(1)>');
    });

    it('tolerates any filters_json shape', () => {
      const component = fixture.componentInstance;
      expect(component.filterChips({ ...queryRow(), filters: null })).toEqual([]);
      expect(component.filterChips({ ...queryRow(), filters: ['a', 'b'] })).toHaveLength(2);
      expect(
        component.filterChips({ ...queryRow(), filters: { nested: { a: 1 } } })[0]?.value,
      ).toBe('{"a":1}');
    });
  });

  describe('top queries summary', () => {
    it('is computed from the current page only', async () => {
      TestBed.resetTestingModule();
      await configure([
        { ...queryRow(), id: 1, query: 'shoes', result_count: 4 },
        { ...queryRow(), id: 2, query: 'Shoes', result_count: 0 },
        { ...queryRow(), id: 3, query: 'bags', result_count: 2 },
      ]);
      signInWith(['search-query-log.show']);
      const scoped = TestBed.createComponent(SearchQueryLogListComponent);
      scoped.detectChanges();

      const top = scoped.componentInstance.topQueries();
      expect(top[0]).toEqual({ query: 'shoes', occurrences: 2, zeroResults: 1 });
      expect(top[1]).toEqual({ query: 'bags', occurrences: 1, zeroResults: 0 });
      // Three rows on the page — the API exposes no aggregate endpoint, so the
      // summary can only ever describe what is on screen.
      expect(scoped.componentInstance.topQueriesRowCount()).toBe(3);
    });

    it('labels itself as page-scoped', () => {
      const host = fixture.nativeElement as HTMLElement;
      const summary = host.querySelector('[data-testid="search-log-top-queries"]');
      expect(summary).not.toBeNull();
      expect(summary?.textContent).toContain('searchQueryLog.topQueries.scopeNote');
    });
  });

  it('badges the cross-tenant scope while no tenant filter is set', () => {
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="search-log-all-tenants"]',
      ),
    ).not.toBeNull();
  });
});

function page(items: readonly SearchQueryLog[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

function pageDropdown(items: readonly { id: number; name: string }[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: items.length,
    },
  };
}

function queryRow(): SearchQueryLog {
  return {
    id: 501,
    tenant_id: 4,
    query: 'حذاء رياضي',
    result_count: 0,
    filters: { categoryId: 7, inStock: true },
    created_at: '2026-08-30T10:04:11+00:00',
  };
}
