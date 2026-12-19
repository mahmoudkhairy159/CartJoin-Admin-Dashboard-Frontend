import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Invoice } from '@domain/models/invoice.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { InvoiceDetailComponent } from './invoice-detail.component';

describe('InvoiceDetailComponent', () => {
  let fixture: ComponentFixture<InvoiceDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };
  let currenciesApi: { listRecords: ReturnType<typeof vi.fn> };

  function configure(
    id: string,
    response: Observable<Invoice | never>,
    options: { currencyCodes?: readonly { id: number; code: string }[] } = {},
  ) {
    api = { show: vi.fn(() => response) };
    currenciesApi = {
      listRecords: vi.fn(() => of(currencyPage(options.currencyCodes ?? [{ id: 1, code: 'EGP' }]))),
    };

    TestBed.configureTestingModule({
      imports: [InvoiceDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: InvoicesApiService, useValue: api },
        // Session-cached lookups the fact cards and line-item cells resolve
        // names through.
        {
          provide: VendorsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 12, name: 'Nile Electronics' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: {
            listRecords: currenciesApi.listRecords,
            listDropdown: () => of(dropdown([{ id: 1, name: 'Egyptian Pound' }])),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    signInWith([]);
    fixture = TestBed.createComponent(InvoiceDetailComponent);
    fixture.detectChanges();
  }

  it('starts in the loading state until the show response lands', () => {
    configure('7001', new Observable<Invoice>(() => undefined));

    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders the show response: summary facts, lines and orders from one call', async () => {
    configure('7001', of(invoiceRow()));
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(api.show).toHaveBeenCalledWith(7001);
    expect(host.textContent).toContain('INV-2026-000042');
    expect(host.textContent).toContain('invoices.detail.readOnly');
  });

  it('labels an issued unpaid document without changing its legal reference', () => {
    configure('7001', of({ ...invoiceRow(), status: InvoiceStatus.ISSUED, paid_at: null }));
    expect(fixture.componentInstance.title()).toBe('INV-2026-000042');
    expect(fixture.nativeElement.textContent).toContain('invoices.document.unpaid');
  });

  it('uses captured payment evidence when the invoice status projection is behind', () => {
    configure(
      '7001',
      of({ ...invoiceRow(), status: InvoiceStatus.ISSUED, document_status: InvoiceStatus.PAID }),
    );
    expect(fixture.componentInstance.title()).toBe('INV-2026-000042');
    expect(fixture.nativeElement.textContent).toContain('invoices.document.paid');
    expect(fixture.nativeElement.textContent).not.toContain('invoices.document.unpaid');
  });

  /**
   * Line-item snapshot rows carry only `vendor_id`; the session-cached lookup
   * supplies the readable name, and a line with no vendor keeps the dash.
   */
  it('resolves the line-item vendor names through the session lookup', async () => {
    configure('7001', of(invoiceRow()));
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Nile Electronics');
    expect(host.textContent).not.toContain('#12');
  });

  /** No ISO code on the lookup → the display name leads, never the raw id. */
  it('falls back to the currency display name before the raw id', async () => {
    configure('7001', of(invoiceRow()), { currencyCodes: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Egyptian Pound');
    expect(host.textContent).not.toContain('#1');
  });

  it('exposes Overview first, then Lines, Orders and Snapshots with counts', () => {
    configure('7001', of(invoiceRow()));
    const tabs = fixture.componentInstance.tabs();

    expect(tabs.map((tab) => tab.id)).toEqual(['overview', 'items', 'orders', 'snapshots']);
    expect(tabs[0]!.labelKey).toBe('relationships.overview');
    expect(tabs[1]!.count).toBe(2);
    expect(tabs[2]!.count).toBe(2);
  });

  /** Money is DECIMAL: a string end-to-end, never parseFloat'd (CLAUDE.md 6). */
  it('renders DECIMAL money strings verbatim in the totals summary, trailing zeros intact', () => {
    configure(
      '7001',
      of(
        invoiceRow({
          subtotal: '1200.00',
          discount_total: '0.00',
          tax_total: '50.70',
          shipping_total: '10.00',
          grand_total: '1260.70',
          tax_rate: '4.2250',
        }),
      ),
    );
    const host = fixture.nativeElement as HTMLElement;

    // The fact grid no longer repeats the money figures — they live once, in
    // the Lines tab's totals summary block.
    const summary = host.querySelector('[data-testid="invoice-summary"]');
    expect(summary).not.toBeNull();
    const text = summary?.textContent ?? '';
    expect(text).toContain('1,200.00');
    expect(text).toContain('0.00');
    expect(text).toContain('50.70');
    expect(text).toContain('10.00');
    expect(text).toContain('1,260.70');
    // The blended rate is metadata, not part of the build-up: not shown twice,
    // and the grid no longer carries it at all.
    expect(host.textContent).not.toContain('invoices.columns.taxRate');
  });

  /**
   * Billing-hardening: the settlement figures are **server-computed**. The
   * browser-side derivation (full grand total unless `paid_at`/`PAID`) is
   * gone — a PARTIALLY_PAID invoice must show the server's `amount_due`, not
   * its grand total, and the paid/credited figures must come from the payload.
   */
  describe('server-computed settlement amounts', () => {
    it('shows amount_paid, amount_credited and the server amount_due for a partially paid invoice', () => {
      configure(
        '7001',
        of(
          invoiceRow({
            status: InvoiceStatus.PARTIALLY_PAID,
            document_status: InvoiceStatus.PARTIALLY_PAID,
            grand_total: '1260.70',
            amount_paid: '600.00',
            amount_credited: '0.00',
            amount_due: '660.70',
          }),
        ),
      );
      const host = fixture.nativeElement as HTMLElement;
      const summary = host.querySelector('[data-testid="invoice-summary"]')!;

      expect(summary.querySelector('[data-testid="invoice-summary-paid"]')?.textContent).toContain(
        '600.00',
      );
      expect(
        summary.querySelector('[data-testid="invoice-summary-credited"]')?.textContent,
      ).toContain('0.00');
      // The server's outstanding figure — NOT the 1260.70 grand total the old
      // client-side computation would have printed here.
      expect(host.querySelector('[data-testid="invoice-summary-due"]')?.textContent).toContain(
        '660.70',
      );
      expect(host.querySelector('[data-testid="invoice-summary-due"]')?.textContent).not.toContain(
        '1,260.70',
      );
      // And the header chip agrees with the canonical status.
      expect(host.textContent).toContain('invoices.document.partiallyPaid');
    });

    it('renders the dash for a settlement figure the payload does not carry yet', () => {
      configure(
        '7001',
        of(invoiceRow({ amount_paid: null, amount_credited: null, amount_due: null })),
      );
      const host = fixture.nativeElement as HTMLElement;
      const due = host.querySelector('[data-testid="invoice-summary-due"]')!;

      expect(due.textContent).toContain('invoices.emptyValue');
      expect(host.querySelector('[data-testid="invoice-summary-paid"]')).toBeNull();
      expect(host.querySelector('[data-testid="invoice-summary-credited"]')).toBeNull();
    });

    it('shows the cancel metadata only for a cancelled invoice', () => {
      configure(
        '7001',
        of(
          invoiceRow({
            status: InvoiceStatus.CANCELLED,
            cancel_reason: 'Duplicate order — customer rechecked out.',
            cancelled_at: '2026-08-05T09:30:00.000000Z',
          }),
        ),
      );
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('[data-testid="invoice-cancel-reason"]')?.textContent).toContain(
        'Duplicate order — customer rechecked out.',
      );
      expect(host.querySelector('[data-testid="invoice-cancelled-at"]')).not.toBeNull();
      expect(host.textContent).toContain('invoices.columns.cancelReason');
    });

    it('omits the cancel metadata when the invoice was never cancelled', () => {
      configure('7001', of(invoiceRow()));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('[data-testid="invoice-cancel-reason"]')).toBeNull();
      expect(host.querySelector('[data-testid="invoice-cancelled-at"]')).toBeNull();
    });

    /**
     * `invoice_number` is null while the invoice is a DRAFT — the number is
     * minted at issuance. Nothing may crash and no empty cell may print.
     */
    it('renders a DRAFT invoice without a number as #id and dashes', () => {
      configure(
        '7001',
        of(
          invoiceRow({
            status: InvoiceStatus.DRAFT,
            document_status: InvoiceStatus.DRAFT,
            invoice_number: null,
            issued_at: null,
          }),
        ),
      );
      const host = fixture.nativeElement as HTMLElement;

      expect(fixture.componentInstance.title()).toBe('#7001');
      expect(host.textContent).toContain('invoices.document.draft');
      expect(host.textContent).not.toContain('INV-2026-000042');
    });

    /** The canonical chip status: the promoted `document_status` wins. */
    it('uses document_status over the lagging raw status in the header and summary', () => {
      configure(
        '7001',
        of(
          invoiceRow({
            status: InvoiceStatus.ISSUED,
            document_status: InvoiceStatus.PAID,
            amount_paid: '1260.70',
            amount_due: '0.00',
          }),
        ),
      );
      const host = fixture.nativeElement as HTMLElement;

      expect(host.textContent).toContain('invoices.document.paid');
      expect(host.textContent).not.toContain('invoices.document.unpaid');
    });
  });

  /**
   * spec 079: 1..N orders per invoice. The set is embedded **complete** in the
   * show response — `OrderFilter` has no `invoiceId()`, so there is no
   * server-filtered orders list to page — and the overview accordion renders
   * it directly.
   */
  it('renders every embedded order for a multi-vendor invoice', () => {
    configure('7001', of(invoiceRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.orders().length).toBe(2);
    expect(host.textContent).toContain('ORD-2026-1001');
    expect(host.textContent).toContain('ORD-2026-1002');
    expect(host.textContent).toContain('invoices.detail.orders.hint');
  });

  it('renders a single-vendor invoice as exactly one order', () => {
    configure('7001', of(invoiceRow({ orders: [invoiceRow().orders![0]!] })));

    expect(fixture.componentInstance.orders().length).toBe(1);
    expect(fixture.componentInstance.tabs()[2]!.count).toBe(1);
  });

  it('renders the embedded lines with their DECIMAL amounts', () => {
    configure('7001', of(invoiceRow()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.items().length).toBe(2);
    expect(host.textContent).toContain('SKU-AAA');
    expect(host.textContent).toContain('299.99');
  });

  /**
   * The snapshots are free-form JSON the backend never pinned a shape for, so
   * they are flattened generically — an arbitrary object must survive, with
   * nested values rendered as their JSON text rather than dropped.
   */
  it('renders an arbitrary snapshot object as generic key/value rows', () => {
    configure(
      '7001',
      of(
        invoiceRow({
          billing_snapshot: {
            name: 'Acme LLC',
            vat_number: 'EG-123',
            address: { line1: '12 Nile St', city: 'Cairo' },
            tags: ['b2b', 'priority'],
            balance_due: 0,
            archived: false,
            note: null,
          },
        }),
      ),
    );

    const entries = fixture.componentInstance.billingSnapshot();
    const byKey = Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));

    expect(entries.map((entry) => entry.key)).toEqual([
      'name',
      'vat_number',
      'address',
      'tags',
      'balance_due',
      'archived',
      'note',
    ]);
    expect(byKey['name']).toBe('Acme LLC');
    expect(byKey['address']).toBe('{"line1":"12 Nile St","city":"Cairo"}');
    expect(byKey['tags']).toBe('["b2b","priority"]');
    expect(byKey['balance_due']).toBe('0');
    expect(byKey['archived']).toBe('false');
    expect(byKey['note']).toBe('invoices.emptyValue');
  });

  it('renders an empty snapshot list when the snapshot is absent', () => {
    configure('7001', of(invoiceRow({ billing_snapshot: null, issuer_snapshot: null })));

    expect(fixture.componentInstance.billingSnapshot()).toEqual([]);
    expect(fixture.componentInstance.issuerSnapshot()).toEqual([]);
  });

  /**
   * The admin guard has no `/pdf` route, so `pdf_ready` is informational: it
   * must never render as a link or a button an operator could press.
   */
  it('renders pdf_ready as a badge, never a link or a button', () => {
    configure('7001', of(invoiceRow({ pdf_ready: true })));
    const host = fixture.nativeElement as HTMLElement;
    const badge = host.querySelector('[data-testid="invoice-pdf-badge"]');

    expect(badge).not.toBeNull();
    expect(badge!.tagName).toBe('SPAN');
    expect(badge!.textContent).toContain('invoices.pdf.ready');
    expect(badge!.querySelector('a, button')).toBeNull();
    expect(badge!.closest('a, button')).toBeNull();
  });

  it('offers no mutating action — the surface is read-only by contract', () => {
    configure('7001', of(invoiceRow()));
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('.app-detail-header__overflow > button')!.click();
    TestBed.tick();
    const text =
      (host.textContent ?? '') +
      (document.querySelector('.detail-actions-menu')?.textContent ?? '');

    expect(text).not.toContain('invoices.actions.cancel');
    expect(text).not.toContain('invoices.actions.export');
    // Download/Print are presentation-only (browser print pipeline) — they
    // mutate nothing. The contract bars *mutating* actions, not document ones.
    expect(text).toContain('invoices.actions.print');
    expect(text).toContain('invoices.actions.download');
    // And neither is a server request: no export job, no PDF fetch.
    expect(text).not.toContain('invoices.pdf.ready');
  });

  it('exposes the snapshot parties as readable bill-from / bill-to cards', () => {
    configure(
      '7001',
      of(
        invoiceRow({
          billing_snapshot: {
            name: 'Sara Nabil',
            phone: '201041100052',
            address_line_1: '8 Market Square',
            city: 'Cairo',
            state: 'Cairo',
            country: 'Egypt',
            postal_code: '11511',
            address_line_2: null,
          },
          issuer_snapshot: {
            legal_name: 'Pawsket',
            email: 'admin@pawsket.seed.test',
            phone: '+201****0052',
            logo_path: null,
            footer_terms: null,
            billing_address: null,
            tax_registration_number: null,
          },
        }),
      ),
    );
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    // Bill from: issuer legal name + contacts.
    const from = host.querySelector('[data-testid="invoice-parties-from"]');
    expect(from?.textContent).toContain('Pawsket');
    expect(from?.textContent).toContain('admin@pawsket.seed.test');

    // Bill to: buyer name + envelope-ordered address, no raw JSON keys.
    const to = host.querySelector('[data-testid="invoice-parties-to"]');
    expect(to?.textContent).toContain('Sara Nabil');
    expect(to?.textContent).toContain('8 Market Square');
    expect(to?.textContent).toContain('11511 Cairo');
    expect(to?.textContent).not.toContain('address_line_1');
    expect(to?.textContent).not.toContain('postal_code');
  });

  it('offers the related Payments tab for the invoice', () => {
    configure('7001', of(invoiceRow()));
    const related = fixture.componentInstance.relatedTabs();

    expect(related.map((tab) => tab.id)).toEqual(['payments']);
    expect(related[0]!.scope).toEqual({ invoiceId: 7001 });
  });

  it('renders a neutral not-found state for 404 — never a logout', async () => {
    const error = { statusCode: 404, message: 'Not found' } as ApiError;
    configure(
      '404',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders not-found for 500 as well', async () => {
    const error = { statusCode: 500, message: 'Server error' } as ApiError;
    configure(
      '404',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('renders the error state with the API message for any other failure', async () => {
    const error = { statusCode: 503, message: 'Service unavailable' } as ApiError;
    configure(
      '7001',
      throwError(() => error),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Service unavailable');
  });

  it('treats a non-numeric route id as not-found without calling the API', () => {
    configure('abc', of(invoiceRow()));

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(api.show).not.toHaveBeenCalled();
  });

  it('navigates back to the invoices list', () => {
    configure('7001', of(invoiceRow()));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();
    expect(navigate).toHaveBeenCalledWith(['/invoices']);
  });
});

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function currencyPage(options: readonly { id: number; code: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 300, current_page: 1, last_page: 1 },
  };
}

function invoiceRow(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 7001,
    tenant_id: 4,
    invoice_number: 'INV-2026-000042',
    series: InvoiceSeries.STANDARD,
    invoiceable_type: null,
    invoiceable_id: null,
    user_id: 55,
    currency_id: 1,
    subtotal: '1200.00',
    discount_total: '0.00',
    tax_total: '50.70',
    shipping_total: '10.00',
    grand_total: '1260.70',
    tax_rate: '4.2250',
    status: InvoiceStatus.ISSUED,
    status_label: 'invoice::app.invoice-status.issued',
    issued_at: '2026-08-01T10:03:58.000000Z',
    due_at: '2026-08-15T10:03:58.000000Z',
    paid_at: null,
    pdf_ready: false,
    created_at: '2026-08-01T10:03:58.000000Z',
    updated_at: '2026-08-02T08:12:40.000000Z',
    billing_snapshot: { name: 'Acme LLC' },
    issuer_snapshot: { name: 'Seed Tenant' },
    items: [
      {
        id: 1,
        order_item_id: 19,
        product_id: 301,
        vendor_id: 12,
        sku: 'SKU-AAA',
        name: 'Wireless keyboard',
        quantity: 1,
        unit_price: '299.99',
        line_subtotal: '299.99',
        discount_amount: '0.00',
        tax_amount: '12.60',
        line_total: '312.59',
        tax_rate: '4.2000',
      },
      {
        id: 2,
        order_item_id: 20,
        product_id: null,
        vendor_id: null,
        sku: 'SKU-BBB',
        name: 'Desk lamp',
        quantity: 2,
        unit_price: '450.00',
        line_subtotal: '900.01',
        discount_amount: '0.00',
        tax_amount: '38.10',
        line_total: '938.11',
        tax_rate: '4.2300',
      },
    ],
    // Two vendors in the cart → two orders under one invoice (spec 079).
    orders: [
      {
        id: 1001,
        order_number: 'ORD-2026-1001',
        status: OrderStatus.CONFIRMED,
        status_label: 'order::app.order-status.confirmed',
        shipping_status: ShippingStatus.PENDING,
        subtotal: '299.99',
        tax_total: '12.60',
        shipping_total: '5.00',
        grand_total: '317.59',
      },
      {
        id: 1002,
        order_number: 'ORD-2026-1002',
        status: OrderStatus.SHIPPED,
        status_label: 'order::app.order-status.shipped',
        shipping_status: ShippingStatus.SHIPPED,
        subtotal: '900.01',
        tax_total: '38.10',
        shipping_total: '5.00',
        grand_total: '943.11',
      },
    ],
    ...overrides,
  };
}
