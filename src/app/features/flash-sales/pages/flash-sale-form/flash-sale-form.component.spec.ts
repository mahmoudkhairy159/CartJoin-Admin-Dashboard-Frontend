import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { FlashSaleStatus } from '@domain/enums/flash-sale-status';
import { FlashSale } from '@domain/models/flash-sale.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { FlashSaleFormComponent } from './flash-sale-form.component';

describe('FlashSaleFormComponent', () => {
  let fixture: ComponentFixture<FlashSaleFormComponent>;
  let api: {
    show: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    const paramMap = convertToParamMap({ id: '7' });
    api = {
      show: vi.fn(() => of(record)),
      updateRecord: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [FlashSaleFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: FlashSalesApiService, useValue: api },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(paramMap),
            snapshot: { paramMap },
          },
        },
      ],
    }).compileComponents();

    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(FlashSaleFormComponent);
    fixture.detectChanges();
  });

  it('loads both locale translations into the edit form', () => {
    expect(fixture.componentInstance.form.getRawValue()).toMatchObject({
      en: { name: 'Weekend Beauty Flash', description: 'Beauty favorites for the weekend.' },
      ar: { name: 'عرض الجمال لنهاية الأسبوع', description: 'مختارات الجمال لنهاية الأسبوع.' },
    });
  });

  it('blocks an invalid schedule locally and renders the date-range error', () => {
    fixture.componentInstance.form.patchValue({
      starts_at_date: '2026-09-10',
      starts_at_time: '12:00',
      ends_at_date: '2026-09-10',
      ends_at_time: '11:00',
    });

    fixture.componentInstance.submit();
    fixture.detectChanges();

    // Same-day comparison runs on the combined instants, so a one-hour
    // backstep on the SAME day is caught — the date-only validator missed it.
    expect(api.updateRecord).not.toHaveBeenCalled();
    expect(text()).toContain('flashSales.form.errors.period');
  });

  it('accepts a same-day schedule whose end time is later', () => {
    fixture.componentInstance.form.patchValue({
      starts_at_date: '2026-09-10',
      starts_at_time: '09:00',
      ends_at_date: '2026-09-10',
      ends_at_time: '20:00',
    });

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(api.updateRecord).toHaveBeenCalled();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/flash-sales', 7]);
  });

  it('maps nested backend errors onto the visible locale and schedule controls', () => {
    api.updateRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'Validation Error, Please check your input',
        errors: {
          'name.en': ['The English name is required.'],
          ends_at: ['The ends at field must be after starts at.'],
        },
      })),
    );

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(text()).toContain('The English name is required.');
    expect(text()).toContain('The ends at field must be after starts at.');
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

const record: FlashSale = {
  id: 7,
  tenant_id: 51,
  name: 'Weekend Beauty Flash',
  slug: 'weekend-beauty-flash',
  description: 'Beauty favorites for the weekend.',
  status: FlashSaleStatus.DRAFT,
  starts_at: '2026-09-10T09:00:00+00:00',
  ends_at: '2026-09-12T09:00:00+00:00',
  image_url: null,
  created_at: '2026-09-01T09:00:00+00:00',
  updated_at: '2026-09-01T09:00:00+00:00',
  translations: {
    en: {
      name: 'Weekend Beauty Flash',
      slug: 'weekend-beauty-flash',
      description: 'Beauty favorites for the weekend.',
    },
    ar: {
      name: 'عرض الجمال لنهاية الأسبوع',
      slug: 'weekend-beauty-flash-ar',
      description: 'مختارات الجمال لنهاية الأسبوع.',
    },
  },
};
