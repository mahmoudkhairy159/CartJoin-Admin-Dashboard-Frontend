import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';

import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { Invoice } from '@domain/models/invoice.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { InvoiceListComponent } from './invoice-list.component';

describe('InvoiceListComponent', () => {
  let fixture: ComponentFixture<InvoiceListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn> };

  async function configure(providers: unknown[] = [], rows: readonly Invoice[] = [invoiceRow()]) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRecords: vi.fn(() => of(page(rows))) };

    await TestBed.configureTestingModule({
      imports: [InvoiceListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: InvoicesApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 1, name: 'EGP' }])) },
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
    signInWith([]);
  }

  beforeEach(async () => {
    await configure();
    fixture = TestBed.createComponent(InvoiceListComponent);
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
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.mat-sort-header-arrow'),
    ).toBeNull();
  });

  it('renders a page-size selector', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('app-paginator')).not.toBeNull();
  });

  /**
   * Read-only surface: index + show only, no create/cancel/PDF/export route on
   * the admin guard, so no CTA of any kind belongs on this page.
   */
  it('renders no create, export or PDF-download control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-invoice"]')).toBeNull();
    expect(host.querySelector('[data-testid="export-invoices"]')).toBeNull();
    expect(host.querySelector('a[download]')).toBeNull();
    expect(host.textContent).not.toContain('invoices.actions.create');
  });

  /** `InvoiceFilter::search()` now exists, so the filter bar's default search box is left enabled. */
  it('renders the search box', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.filter-bar__search-input')).not.toBeNull();
  });

  it('renders every declared column in contract order', () => {
    expect(fixture.componentInstance.columns().map((column) => column.key)).toEqual([
      'id',
      'invoice_number',
      'tenant_name',
      'series',
      'customer',
      'status',
      'grand_total',
      'currency',
      'issued_at',
      'pdf_ready',
      'actions',
    ]);
  });

  it('resolves tenant and currency names from the cached lookups', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Acme');
    expect(text).toContain('EGP');
  });

  /**
   * The admin list eager-loads the buyer and the currency, so the payload
   * name/code leads; the muted `#id` (via the cached lookups) covers
   * pre-refresh payloads and a buyer-less checkout-originated invoice keeps
   * its dash.
   */
  it('leads the customer and currency cells with the payload names', () => {
    const columns = fixture.componentInstance.columns();
    const customer = columns.find((column) => column.key === 'customer')!.referenceName!;
    const currency = columns.find((column) => column.key === 'currency')!.referenceName!;

    expect(customer({ ...invoiceRow(), user_name: 'Jane Shopper' })).toBe('Jane Shopper');
    expect(customer(invoiceRow())).toBeNull();
    // The dash goes through i18n — the translate stub echoes the key.
    expect(customer({ ...invoiceRow(), user_id: null })).toBe('invoices.emptyValue');

    expect(currency({ ...invoiceRow(), currency_code: 'EGP' })).toBe('EGP');
    expect(currency(invoiceRow())).toBe('EGP');
    expect(currency({ ...invoiceRow(), currency_id: null })).toBe('invoices.emptyValue');
  });

  it('renders the invoice number, series, customer id and a view action', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('INV-2026-000123');
    expect(host.textContent).toContain('invoices.series.standard');
    expect(host.textContent).toContain('#77');
    expect(host.querySelector('.invoice-list__view-action')).not.toBeNull();
    expect(fixture.componentInstance.columns().at(-1)).toEqual({
      key: 'actions',
      header: 'table.columns.actions',
      align: 'end',
    });
  });

  it('renders the status as a chip, never the backend translation key', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-status-chip')).not.toBeNull();
    expect(host.textContent).toContain('invoices.status.issued');
    expect(host.textContent).not.toContain('invoice::app.invoice-status.issued');
  });

  /** Money is DECIMAL end-to-end; the trailing zero must survive. */
  it('renders grand_total verbatim as the DECIMAL string it arrives as', () => {
    const cell = (fixture.nativeElement as HTMLElement).querySelector('.invoice-list__amount');
    expect(cell?.textContent?.trim()).toBe('1240.50');
  });

  /** `pdf_ready` is informational: the admin guard has no `/pdf` route. */
  it('renders the PDF state as a badge, not a download link', () => {
    const badge = (fixture.nativeElement as HTMLElement).querySelector('.invoice-list__pdf');
    expect(badge).not.toBeNull();
    expect(badge?.tagName).toBe('APP-STATUS-CHIP');
    expect(badge?.getAttribute('title')).toBe('invoices.pdf.hint');
    expect(badge?.textContent).toContain('invoices.pdf.ready');
  });

  /** Plan §5.2 — the badge marks the unfiltered cross-tenant book. */
  it('shows the all-tenants badge while no tenantId filter is set', () => {
    const badge = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="invoices-all-tenants"]',
    );
    expect(badge).not.toBeNull();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
  });

  /** Only the keys `InvoiceFilter` implements and can honestly offer. */
  it('exposes exactly the tenant, status and issuedAtRange controls', () => {
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'status',
      'issuedAtRange',
    ]);
  });

  it('links the detail route for a row', () => {
    expect(fixture.componentInstance.detailLink(invoiceRow())).toEqual(['/invoices', 5501]);
  });

  it('renders the unfiltered empty state when nothing has been issued', async () => {
    TestBed.resetTestingModule();
    await configure([], []);
    const empty = TestBed.createComponent(InvoiceListComponent);
    empty.detectChanges();
    expect((empty.nativeElement as HTMLElement).textContent).toContain('invoices.list.empty.title');
  });

  it('renders the filtered empty state when a filter is narrowing', async () => {
    TestBed.resetTestingModule();
    const queryParamMap = convertToParamMap({ page: '1', status: String(InvoiceStatus.PAID) });
    const emptyApi = { listRecords: vi.fn(() => of(page([]))) };

    await TestBed.configureTestingModule({
      imports: [InvoiceListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: InvoicesApiService, useValue: emptyApi },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(pageDropdown([])) },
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

    const filtered = TestBed.createComponent(InvoiceListComponent);
    filtered.detectChanges();
    expect((filtered.nativeElement as HTMLElement).textContent).toContain(
      'invoices.list.filteredEmpty.title',
    );
  });

  it('renders the loading block before the first page arrives', async () => {
    TestBed.resetTestingModule();
    const loading = await createWith(() => NEVER);
    expect(
      (loading.nativeElement as HTMLElement).querySelector('app-loading-block'),
    ).not.toBeNull();
  });

  it('renders the error state and retries on demand', async () => {
    TestBed.resetTestingModule();
    const fetch = vi.fn(() => throwError(() => ({ message: 'errors.generic' })));
    const errored = await createWith(fetch);

    const host = errored.nativeElement as HTMLElement;
    expect(host.querySelector('app-error-state')).not.toBeNull();

    errored.componentInstance.retry();
    expect(fetch.mock.calls.length).toBeGreaterThan(1);
  });

  describe('embedded in a parent detail page', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure([{ provide: RELATED_LIST_SCOPE, useValue: { status: InvoiceStatus.PAID } }]);
      fixture = TestBed.createComponent(InvoiceListComponent);
      fixture.detectChanges();
    });

    /** The parent scope is immutable, so its control would be a dead input. */
    it('hides the filter control whose key the parent scope fixes', () => {
      expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
        'tenantId',
        'issuedAtRange',
      ]);
    });

    it('applies the fixed scope to every fetch', async () => {
      await fixture.whenStable();
      expect(api.listRecords.mock.calls[0]![0].status).toBe(InvoiceStatus.PAID);
    });
  });

  /** Builds a fixture around an arbitrary `listRecords` implementation. */
  async function createWith(
    listRecords: () => Observable<unknown>,
  ): Promise<ComponentFixture<InvoiceListComponent>> {
    const queryParamMap = convertToParamMap({ page: '1' });

    await TestBed.configureTestingModule({
      imports: [InvoiceListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: InvoicesApiService, useValue: { listRecords } },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(pageDropdown([])) } },
        { provide: CurrenciesApiService, useValue: { listDropdown: () => of(pageDropdown([])) } },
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

    const created = TestBed.createComponent(InvoiceListComponent);
    created.detectChanges();
    return created;
  }
});

function page(items: readonly Invoice[]) {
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

function invoiceRow(): Invoice {
  return {
    id: 5501,
    tenant_id: 4,
    invoice_number: 'INV-2026-000123',
    series: InvoiceSeries.STANDARD,
    invoiceable_type: null,
    invoiceable_id: null,
    user_id: 77,
    currency_id: 1,
    subtotal: '1100.00',
    discount_total: '0.00',
    tax_total: '90.50',
    shipping_total: '50.00',
    grand_total: '1240.50',
    tax_rate: '8.23',
    status: InvoiceStatus.ISSUED,
    status_label: 'invoice::app.invoice-status.issued',
    issued_at: '2026-08-02T10:04:11.000000Z',
    due_at: '2026-08-16T10:04:11.000000Z',
    paid_at: null,
    pdf_ready: true,
    created_at: '2026-08-02T10:03:58.000000Z',
  };
}
