import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { InvoiceSequenceIntegrityRow } from '@domain/models/invoice.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { apiUrl } from '../../../../../testing/api-url';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { InvoiceSequenceIntegrityComponent } from './invoice-sequence-integrity.component';

describe('InvoiceSequenceIntegrityComponent', () => {
  let fixture: ComponentFixture<InvoiceSequenceIntegrityComponent>;
  let api: { sequenceIntegrity: ReturnType<typeof vi.fn> };
  let navigate: Router['navigate'] & ReturnType<typeof vi.fn>;

  /** Keeps the tenant picker and TenantLookup off the network. */
  function tenantsApiStub() {
    return {
      listDropdown: vi.fn(() => of(emptyDropdownPage())),
    };
  }

  /**
   * `initialQuery` seeds the URL scope the component restores on open, using
   * the same `ActivatedRoute` stub idiom the list specs use.
   */
  function configure(
    response: Observable<InvoiceSequenceIntegrityRow[] | undefined | never>,
    initialQuery: Record<string, string> = {},
  ) {
    api = { sequenceIntegrity: vi.fn(() => response) };
    const queryParamMap = convertToParamMap(initialQuery);
    navigate = vi.fn(() => Promise.resolve(true)) as typeof navigate;

    TestBed.configureTestingModule({
      imports: [InvoiceSequenceIntegrityComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
        { provide: InvoicesApiService, useValue: api },
        { provide: TenantsApiService, useValue: tenantsApiStub() },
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

    // Stubbed rather than driven for real: `provideRouter([])` has no route to
    // navigate relative to, and the assertion is about what the component asks
    // the router for, not about the router itself.
    TestBed.inject(Router).navigate = navigate;

    fixture = TestBed.createComponent(InvoiceSequenceIntegrityComponent);
    fixture.detectChanges();
  }

  it('loads the cross-tenant report on open and renders every row', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(api.sequenceIntegrity).toHaveBeenCalledWith(undefined);
    expect(fixture.componentInstance.rows().length).toBe(3);
    expect(host.querySelectorAll('tbody tr').length).toBe(3);
    expect(host.textContent).toContain('Sep 2026');
    expect(host.querySelector('[title="202609"]')).not.toBeNull();
  });

  /**
   * `integrityReport()` is returned through `successResponse()` unwrapped: the
   * envelope's `data` is a **bare array**, never `{ data, pagination }`. There
   * is nothing to page, so the screen must not render a paginator.
   */
  it('renders no paginator or page-size selector — the payload is a bare array', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('mat-paginator')).toBeNull();
    expect(host.querySelector('.mat-mdc-paginator')).toBeNull();
  });

  it('treats a missing body as an empty report rather than an error', () => {
    configure(of(undefined));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.rows()).toEqual([]);
  });

  it('flags gaps with attention and keeps consistent rows neutral', () => {
    configure(of(rows()));
    const instance = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(instance.stateValue(rows()[0]!)).toBe('ok');
    expect(instance.stateValue(rows()[2]!)).toBe('gap');
    expect(instance.gapCount()).toBe(1);

    // Scoped to the table: the stacked mobile cards repeat every chip.
    const chips = Array.from(host.querySelectorAll('table app-status-chip .badge'));
    expect(chips.length).toBe(3);
    expect(chips[0]!.closest('app-status-chip')!.classList).toContain('app-status-chip--muted');
    expect(chips[0]!.textContent).toContain('invoices.sequences.state.ok');
    expect(chips[2]!.closest('app-status-chip')!.classList).toContain('app-status-chip--warning');
    expect(chips[2]!.textContent).toContain('invoices.sequences.state.gap');
  });

  it('summarises the report with a single tenant picker', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(host.querySelector('[data-testid="invoice-sequences-all-tenants"]')).toBeNull();
    expect(host.querySelectorAll('app-entity-select')).toHaveLength(1);
    expect(host.querySelector('[data-testid="invoice-sequences-summary"]')?.textContent).toContain(
      'invoices.sequences.summary.total',
    );
  });

  it('refetches scoped to the selected tenant and drops the all-tenants badge', () => {
    configure(of(rows()));
    const host = fixture.nativeElement as HTMLElement;

    fixture.componentInstance.tenantControl.setValue(4);
    fixture.detectChanges();

    expect(api.sequenceIntegrity).toHaveBeenCalledTimes(2);
    expect(api.sequenceIntegrity).toHaveBeenLastCalledWith(4);
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
    expect(host.querySelector('[data-testid="invoice-sequences-all-tenants"]')).toBeNull();
  });

  /**
   * The scope belongs in the URL, not in component state, so a narrowed report
   * is shareable and survives reload (CLAUDE.md, "State and data patterns").
   * The URL keeps the dashboard-wide camelCase `tenantId`; the endpoint's
   * snake_case `tenant_id` is a wire-edge concern and must not leak into it.
   */
  it('writes the selected tenant to the URL as camelCase tenantId, and clears it', () => {
    configure(of(rows()));

    fixture.componentInstance.tenantControl.setValue(4);
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({
        queryParams: { tenantId: 4 },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );

    // `null`, not `''` or `undefined` — Angular drops the param under `merge`,
    // so clearing the picker leaves a clean URL rather than `?tenantId=`.
    fixture.componentInstance.tenantControl.setValue(null);
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { tenantId: null } }),
    );
  });

  it('restores the scope from the URL on open, in a single scoped request', () => {
    configure(of(rows()), { tenantId: '7' });

    expect(fixture.componentInstance.tenantControl.value).toBe(7);
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
    // Restoring must not emit `valueChanges`: one scoped request, not an
    // unscoped fetch followed by a scoped correction.
    expect(api.sequenceIntegrity).toHaveBeenCalledTimes(1);
    expect(api.sequenceIntegrity).toHaveBeenCalledWith(7);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ignores a malformed tenantId in the URL rather than scoping to garbage', () => {
    configure(of(rows()), { tenantId: 'abc' });

    expect(fixture.componentInstance.tenantControl.value).toBeNull();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(api.sequenceIntegrity).toHaveBeenCalledWith(undefined);
  });

  it('renders the unfiltered empty state when no tenant has numbered anything', () => {
    configure(of([]));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('invoices.sequences.empty.title');
    expect(host.textContent).not.toContain('invoices.sequences.filteredEmpty.title');
  });

  it('renders the filtered empty state, and clearing it returns to all tenants', () => {
    configure(of([]));
    const host = fixture.nativeElement as HTMLElement;

    fixture.componentInstance.tenantControl.setValue(9);
    fixture.detectChanges();
    expect(host.textContent).toContain('invoices.sequences.filteredEmpty.title');

    fixture.componentInstance.clearTenant();
    fixture.detectChanges();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(api.sequenceIntegrity).toHaveBeenLastCalledWith(undefined);
  });

  it('renders the error state with the API message and retries on demand', () => {
    const error = { statusCode: 500, message: 'Boom' } as ApiError;
    configure(throwError(() => error));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Boom');
    expect(host.textContent).toContain('invoices.sequences.error.title');

    fixture.componentInstance.retry();
    expect(api.sequenceIntegrity).toHaveBeenCalledTimes(2);
  });

  /**
   * The narrowing param is read straight off the request
   * (`$request->query('tenant_id')`), not through `EloquentFilter` — so it is
   * **snake_case**, unlike the `tenantId` every list filter sends.
   */
  describe('on the wire', () => {
    let http: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [InvoiceSequenceIntegrityComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          provideTranslateStub(),
          { provide: TenantsApiService, useValue: tenantsApiStub() },
        ],
      }).compileComponents();

      http = TestBed.inject(HttpTestingController);
      // The scope write is exercised above; here the router config is empty, so
      // a real navigation would reject with NG04002 and mask the HTTP asserts.
      TestBed.inject(Router).navigate = vi.fn(() => Promise.resolve(true)) as Router['navigate'];
      fixture = TestBed.createComponent(InvoiceSequenceIntegrityComponent);
      fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('requests /invoice-sequences/integrity with no tenant param while unscoped', () => {
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/invoice-sequences/integrity'),
      );

      expect(request.request.method).toBe('GET');
      expect(request.request.params.has('tenant_id')).toBe(false);
      expect(request.request.params.has('tenantId')).toBe(false);

      request.flush({ success: true, statusCode: 200, data: rows() });
      fixture.detectChanges();

      // A bare array survives normalization untouched — no pagination wrapper.
      expect(fixture.componentInstance.rows().length).toBe(3);
    });

    it('sends the narrowing param as snake_case tenant_id', () => {
      http
        .expectOne((candidate) => candidate.url === apiUrl('/invoice-sequences/integrity'))
        .flush({ success: true, statusCode: 200, data: [] });

      fixture.componentInstance.tenantControl.setValue(4);
      fixture.detectChanges();

      const scoped = http.expectOne(
        (candidate) => candidate.url === apiUrl('/invoice-sequences/integrity'),
      );
      expect(scoped.request.params.get('tenant_id')).toBe('4');
      expect(scoped.request.params.has('tenantId')).toBe(false);

      scoped.flush({ success: true, statusCode: 200, data: rows() });
    });
  });
});

function rows(): InvoiceSequenceIntegrityRow[] {
  return [
    {
      tenant_id: 4,
      series: InvoiceSeries.STANDARD,
      period: '202609',
      last_number: 42,
      expected_count: 42,
      gap: false,
    },
    {
      tenant_id: 4,
      series: InvoiceSeries.CREDIT_NOTE,
      period: '202609',
      last_number: 3,
      expected_count: 3,
      gap: false,
    },
    {
      tenant_id: 7,
      series: InvoiceSeries.STANDARD,
      period: '2026',
      last_number: 120,
      expected_count: 118,
      gap: true,
    },
  ];
}

function emptyDropdownPage(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: {
      total: 0,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: null,
      to: null,
    },
  };
}
