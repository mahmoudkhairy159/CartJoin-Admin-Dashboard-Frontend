import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { REPORT_PERIODS, ReportResponse } from '../../reports.types';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportExportAdapter } from '../../services/report-export.adapter';
import { ReportViewComponent } from './report-view.component';

/**
 * The `:type` route param is the only thing separating an unknown report from a
 * real one awaiting its nightly snapshot — both are a 200 with
 * `available:false` — so it is always supplied as a real param here.
 */
describe('ReportViewComponent', () => {
  let fixture: ComponentFixture<ReportViewComponent>;
  let api: { read: ReturnType<typeof vi.fn>; downloadExport: ReturnType<typeof vi.fn> };

  async function configure(type: string, response: ReportResponse) {
    api = {
      read: vi.fn(() => of(response)),
      downloadExport: vi.fn(() => of(new Blob())),
    };

    await TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ReportsApiService, useValue: api },
        {
          provide: ReportExportAdapter,
          useValue: { startAndPoll: () => of(), pollStatus: () => of() },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ type })),
            queryParamMap: of(convertToParamMap({})),
            queryParams: of({}),
            snapshot: {
              queryParamMap: convertToParamMap({}),
              paramMap: convertToParamMap({ type }),
            },
          },
        },
      ],
    }).compileComponents();

    signInWith(['reports.show', 'reports.export']);
    fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function testId(id: string): HTMLElement | null {
    return host().querySelector(`[data-testid="${id}"]`);
  }

  function snapshot(type: string, data: Record<string, unknown>): ReportResponse {
    return {
      report_type: type,
      available: true,
      period_start: '2026-09-01',
      period_end: '2026-09-01',
      data,
    };
  }

  it('offers exactly the three periods the controller accepts', async () => {
    await configure('revenue', snapshot('revenue', { paid_total: '0.00' }));

    const buttons = testId('report-period-control')?.querySelectorAll('button') ?? [];
    expect(buttons.length).toBe(3);
    expect([...buttons].map((button) => button.getAttribute('data-testid'))).toEqual(
      REPORT_PERIODS.map((period) => `report-period-${period}`),
    );
  });

  it('renders money verbatim as strings and never reformats it', async () => {
    await configure(
      'revenue',
      snapshot('revenue', {
        paid_total: '1200.50',
        refunded_total: '0.00',
        net_revenue: '1200.50',
        payment_count: 4,
      }),
    );

    const rendered = host().textContent ?? '';
    expect(testId('report-metrics')).not.toBeNull();
    expect(rendered).toContain('1200.50');
    expect(rendered).toContain('0.00');
    // No thousands separator, no currency symbol, no rounding.
    expect(rendered).not.toContain('1,200.5');
  });

  it('renders top_products as a small table', async () => {
    await configure(
      'products',
      snapshot('products', {
        top_products: [
          { product_id: 12, name: 'Blue mug', quantity: 9, revenue: '180.00', refunded: '0.00' },
          { product_id: 13, name: 'Red mug', quantity: 4, revenue: '80.00', refunded: '20.00' },
        ],
      }),
    );

    const table = testId('report-top-products');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('tbody tr').length).toBe(2);
    expect(host().textContent).toContain('Blue mug');
    expect(host().textContent).toContain('180.00');
  });

  it('tolerates unknown by_status buckets instead of dropping them', async () => {
    await configure(
      'payments',
      snapshot('payments', { by_status: { succeeded: 12, some_future_state: 3, '7': 1 } }),
    );

    const breakdown = testId('report-breakdown-by_status');
    expect(breakdown).not.toBeNull();
    expect(breakdown?.querySelectorAll('li').length).toBe(3);
    // Unmapped buckets are humanized, never discarded.
    expect(host().textContent).toContain('Some future state');
  });

  it('renders available:false as a not-generated-yet state, not an error', async () => {
    await configure('profit', {
      report_type: 'profit',
      available: false,
      reason: 'not_yet_available',
    });

    expect(testId('report-unavailable')).not.toBeNull();
    expect(testId('report-error')).toBeNull();
  });

  it('renders an unknown type as not-found without issuing a request', async () => {
    await configure('nonsense', { report_type: 'nonsense', available: false, reason: 'x' });

    expect(testId('report-unknown-type')).not.toBeNull();
    expect(api.read).not.toHaveBeenCalled();
  });
});
