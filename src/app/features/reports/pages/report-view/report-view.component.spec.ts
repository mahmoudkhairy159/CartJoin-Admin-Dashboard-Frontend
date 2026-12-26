import { TranslateService } from '@ngx-translate/core';
import { signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { provideTranslateService } from '@ngx-translate/core';
import EN from '../../../../../../public/i18n/en.json';
import AR from '../../../../../../public/i18n/ar.json';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Observable, Subject, of } from 'rxjs';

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
  let api: { read: ReturnType<typeof vi.fn>; download: ReturnType<typeof vi.fn> };

  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  async function configure(type: string, response: ReportResponse | Observable<ReportResponse>) {
    queryParams = new BehaviorSubject(convertToParamMap({}));
    api = {
      read: vi.fn(() => (response instanceof Observable ? response : of(response))),
      download: vi.fn(() => of(new Blob())),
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
            queryParamMap: queryParams,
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

  it.each(['period control', 'URL filters'] as const)(
    'cancels an obsolete snapshot after changing the %s',
    async (source) => {
      const staleRead = new Subject<ReportResponse>();
      const freshRead = new Subject<ReportResponse>();
      await configure('revenue', staleRead);
      const component = fixture.componentInstance;
      api.read.mockReturnValue(freshRead);
      expect(staleRead.observed).toBe(true);

      if (source === 'period control') {
        component.selectPeriod('monthly');
      } else {
        queryParams.next(convertToParamMap({ period: 'monthly' }));
      }
      expect(staleRead.observed).toBe(false);
      expect(api.read).toHaveBeenLastCalledWith(
        'revenue',
        expect.objectContaining({ period: 'monthly' }),
      );

      staleRead.next(snapshot('revenue', { paid_total: '11.00' }));
      expect(component.status()).toBe('loading');
      freshRead.next(snapshot('revenue', { paid_total: '22.00' }));
      const current = component.sections();
      expect(current?.metrics).toEqual(
        expect.arrayContaining([expect.objectContaining({ value: '22.00' })]),
      );
      staleRead.error({ statusCode: 500, message: 'old snapshot failed' });
      expect(component.sections()).toBe(current);
      expect(component.status()).toBe('ready');

      fixture.destroy();
      expect(freshRead.observed).toBe(false);
    },
  );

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

  it('drops a finished export when the period changes so no stale artifact is offered', async () => {
    await configure('revenue', snapshot('revenue', { paid_total: '0.00' }));
    TestBed.inject(ReportExportAdapter).startAndPoll = () =>
      of({ phase: 'ready', jobId: '11111111-1111-4111-8111-111111111111' }) as never;

    fixture.componentInstance.startExport();
    fixture.detectChanges();
    expect(testId('report-export-download')).not.toBeNull();

    const periodButtons = testId('report-period-control')?.querySelectorAll('button') ?? [];
    (periodButtons[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    // The queued job froze the old period; the ready artifact must vanish.
    expect(testId('report-export-download')).toBeNull();
    expect(testId('report-export-start')).not.toBeNull();
  });

  it('drops a finished export when the date range changes', async () => {
    await configure('revenue', snapshot('revenue', { paid_total: '0.00' }));
    TestBed.inject(ReportExportAdapter).startAndPoll = () =>
      of({ phase: 'ready', jobId: '11111111-1111-4111-8111-111111111111' }) as never;

    fixture.componentInstance.startExport();
    fixture.detectChanges();
    expect(testId('report-export-download')).not.toBeNull();

    fixture.componentInstance.fromControl.setValue('2026-09-02');
    fixture.detectChanges();

    expect(testId('report-export-download')).toBeNull();
  });

  it('downloads the ready artifact by job id on the fixed authenticated path', async () => {
    await configure('revenue', snapshot('revenue', { paid_total: '0.00' }));
    TestBed.inject(ReportExportAdapter).startAndPoll = () =>
      of({ phase: 'ready', jobId: '11111111-1111-4111-8111-111111111111' }) as never;

    fixture.componentInstance.startExport();
    fixture.detectChanges();
    (testId('report-export-download') as HTMLButtonElement).click();

    expect(api.download).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111');
  });
});

describe('Localized financial report snapshots', () => {
  async function render(
    locale: 'en' | 'ar',
    type: 'profit' | 'revenue',
    data: Record<string, unknown>,
  ) {
    await TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateService({ lang: 'en' }),
        {
          provide: I18nService,
          useFactory: (translations: TranslateService) => ({
            language: signal(locale),
            catalogueVersion: signal(0),
            instant: (key: string) => translations.instant(key),
          }),
          deps: [TranslateService],
        },
        {
          provide: ReportsApiService,
          useValue: {
            read: () =>
              of({
                report_type: type,
                available: true,
                data,
              }),
          },
        },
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
              paramMap: convertToParamMap({ type }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();
    const translations = TestBed.inject(TranslateService);
    translations.setTranslation('en', EN);
    translations.setTranslation('ar', AR);
    translations.use(locale);
    signInWith(['reports.show']);
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it.each(['en', 'ar'] as const)(
    'keeps %s revenue in its currency and labels payment and refund amounts',
    async (locale) => {
      const host = await render(locale, 'revenue', {
        paid_total: '105.00',
        refunded_total: '10.25',
        net_revenue: '94.75',
        payment_count: 4,
        by_currency: [
          {
            currency_id: 1,
            currency_code: 'EGP',
            paid_total: '100.00',
            payment_count: 3,
            gross_by_provider: { bank_transfer: '45.25', paymob: '54.75' },
            refunded_total: '3.00',
            refunded_by_rail: { external: '0.00', wallet: '2.00', gift_card: '1.00' },
            net_revenue: '97.00',
            net_external: '100.00',
          },
          {
            currency_id: 2,
            currency_code: 'USD',
            paid_total: '5.00',
            payment_count: 1,
            gross_by_provider: [],
            refunded_total: '7.25',
            refunded_by_rail: { external: '7.25', wallet: '0.00', gift_card: '0.00' },
            net_revenue: '-2.25',
            net_external: '-2.25',
          },
        ],
      });
      const ar = locale === 'ar';
      const table = host.querySelector('table');
      expect(table?.getAttribute('aria-label')).toBe(
        ar ? 'الإيرادات حسب العملة' : 'Revenue by currency',
      );
      expect(table?.textContent).toContain(
        ar ? 'صافي المدفوعات الخارجية' : 'Net external payments',
      );
      const rows = [...(table?.querySelectorAll('tbody tr') ?? [])];
      expect(rows).toHaveLength(2);
      const egp = rows[0]?.textContent;
      expect(egp).toContain('EGP');
      expect(egp).toContain(ar ? 'تحويل بنكي' : 'Bank transfer');
      expect(egp).toMatch(/(?:تحويل بنكي|Bank transfer)\s+45\.25/);
      expect(egp).toContain(ar ? 'بطاقة هدايا' : 'Gift card');
      expect(egp).toContain(ar ? 'المحفظة' : 'Wallet');
      expect(egp).toContain('2.00');
      expect(egp).not.toContain('{');
      expect(rows[1]?.textContent).toContain('USD');
      expect(rows[1]?.textContent).toContain('-2.25');
      expect(
        [...rows[1]!.querySelectorAll('bdi[dir=ltr]')].some(
          (value) => value.textContent?.trim() === '-2.25',
        ),
      ).toBe(true);
      expect(rows[1]?.textContent).not.toContain('45.25');
      expect(rows[1]?.textContent).not.toContain('[]');
      for (const mixed of ['105.00', '10.25', '94.75']) {
        expect(host.textContent).not.toContain(mixed);
      }
      expect(host.textContent).toContain((ar ? AR : EN).reports.fields.payment_count);
    },
  );

  it('retains a retired provider and identifies a single currency without a code', async () => {
    const host = await render('en', 'revenue', {
      paid_total: '17.95',
      by_currency: [
        {
          currency_id: 37,
          currency_code: null,
          paid_total: '17.95',
          payment_count: 1,
          gross_by_provider: { legacy_method: '17.95' },
          refunded_total: '0.00',
          refunded_by_rail: {},
          net_revenue: '17.95',
          net_external: '17.95',
        },
      ],
    });
    const row = host.querySelector('tbody tr');
    expect(row?.textContent).toContain('#37');
    expect(row?.textContent).toContain('legacy method');
    expect(row?.textContent).toContain('17.95');
    expect(row?.textContent).not.toContain('[object Object]');
    expect(row?.textContent).not.toContain('reports.');
  });

  it('keeps legacy revenue without a currency breakdown', async () => {
    const host = await render('en', 'revenue', { paid_total: '122.50' });
    expect(host.textContent).toContain('122.50');
    expect(host.querySelector('table')).toBeNull();
  });

  it.each(['en', 'ar'] as const)(
    'renders %s fee reversals, signed manual balance and recorded transfers by currency',
    async (locale) => {
      const host = await render(locale, 'profit', {
        currency_rows: [
          {
            currency_id: 1,
            currency_code: 'EGP',
            net_commission: '8.00',
            commission_adjustments: '-2.00',
            manual_vendor_adjustments: '-4.25',
            pending_refund_effect_count: 0,
            vendor_paid: '40.00',
          },
          {
            currency_id: 2,
            currency_code: 'USD',
            net_commission: null,
            commission_adjustments: '0.00',
            manual_vendor_adjustments: '1.75',
            pending_refund_effect_count: 1,
            vendor_paid: '13.20',
          },
        ],
      });
      const labels = (locale === 'ar' ? AR : EN).reports.fields;
      const table = host.querySelector('table');
      expect(table?.getAttribute('aria-label')).toBe(labels.currency_rows);
      expect(table?.textContent).toContain(labels.commission_adjustments);
      expect(table?.textContent).toContain(labels.manual_vendor_adjustments);
      expect(table?.textContent).toContain(labels.vendor_paid);
      expect(table?.textContent).toContain(labels.pending_refund_effect_count);
      const rows = [...(table?.querySelectorAll('tbody tr') ?? [])];
      expect(rows).toHaveLength(2);
      expect(rows[0]?.textContent).toContain('EGP');
      expect(rows[0]?.textContent).toContain('-4.25');
      expect(rows[0]?.textContent).toContain('40.00');
      expect(rows[1]?.textContent).toContain('USD');
      expect(rows[1]?.textContent).toContain('1.75');
      expect(rows[1]?.textContent).toContain('13.20');
      expect(rows[1]?.textContent).not.toContain('8.00');
      const basis = host.querySelector('[data-testid="profit-basis"]');
      expect(basis?.textContent).toContain(
        locale === 'en'
          ? 'Statement movement excludes carried balances.'
          : 'لا تشمل حركة الكشف الأرصدة المرحلة.',
      );
    },
  );
});
