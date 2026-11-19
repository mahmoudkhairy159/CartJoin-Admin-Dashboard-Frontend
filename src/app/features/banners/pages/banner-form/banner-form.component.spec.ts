import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { BannerPlacement } from '@domain/enums/banner-placement';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { BannersApiService } from '../../services/banners-api.service';
import { BannerFormComponent } from './banner-form.component';

describe('BannerFormComponent', () => {
  let fixture: ComponentFixture<BannerFormComponent>;
  let params: BehaviorSubject<ParamMap>;
  let api: {
    show: ReturnType<typeof vi.fn>;
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({}));
    const queryParamMap = convertToParamMap({});
    api = {
      show: vi.fn(),
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [BannerFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: BannersApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(page([])) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params.asObservable(),
            snapshot: { paramMap: params.value, queryParamMap },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BannerFormComponent);
    fixture.detectChanges();
  });

  it('offers rendered placements for new banners and keeps an existing legacy placement editable', () => {
    const component = fixture.componentInstance;
    const choices = () => component.placementOptions().map(({ value }) => value);
    const rendered = [
      BannerPlacement.HOMEPAGE_HERO,
      BannerPlacement.HOMEPAGE_PROMO,
      BannerPlacement.PRODUCT_PAGE_SIDE,
    ];
    expect(choices()).toEqual(rendered);

    api.show.mockReturnValueOnce(
      of({
        tenant_id: 51,
        placement: BannerPlacement.POPUP,
        is_active: 1,
        starts_at: null,
        ends_at: null,
      }),
    );
    params.next(convertToParamMap({ id: '7' }));
    expect(choices()).toEqual([...rendered, BannerPlacement.POPUP]);
    expect(component.form.controls.placement.value).toBe(BannerPlacement.POPUP);

    params.next(convertToParamMap({}));
    expect(choices()).toEqual(rendered);
  });

  it('blocks invalid values locally and renders actionable input errors', () => {
    const component = fixture.componentInstance;
    component.form.patchValue({
      tenant_id: 51,
      en: { title: 'Homepage campaign' },
      ar: { title: 'حملة الصفحة الرئيسية' },
      placement: BannerPlacement.HOMEPAGE_HERO,
      link_url: 'not a valid URL',
      sort_order: 0,
      starts_at_date: '2026-09-10',
      starts_at_time: '10:00',
      ends_at_date: '2026-09-10',
      ends_at_time: '09:00',
    });

    component.submit();
    fixture.detectChanges();

    expect(api.createRecord).not.toHaveBeenCalled();
    expect(text()).toContain('banners.form.errors.linkUrl');
    expect(text()).toContain('validation.min');
    expect(text()).toContain('banners.form.errors.period');
  });

  it('maps backend validation errors to the matching visible controls', () => {
    api.createRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'Validation Error, Please check your input',
        errors: {
          link_url: ['The link URL must be a valid URL.'],
          ends_at: ['The ends at field must be after or equal to starts at.'],
          'en.title': ['The English title has already been used.'],
        },
      })),
    );
    validForm();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(text()).toContain('The link URL must be a valid URL.');
    expect(text()).toContain('The ends at field must be after or equal to starts at.');
    expect(text()).toContain('The English title has already been used.');
  });

  it.each([{ starts_at_date: '' }, { ends_at_time: '' }])(
    'blocks incomplete schedule pairs before saving',
    (incompleteBoundary) => {
      validForm();
      fixture.componentInstance.form.patchValue(incompleteBoundary);

      fixture.componentInstance.submit();
      fixture.detectChanges();

      expect(api.createRecord).not.toHaveBeenCalled();
      expect(text()).toContain('banners.form.errors.dateTimeIncomplete');
    },
  );

  it('keeps a complete end-only schedule and a storefront path', () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    validForm();
    fixture.componentInstance.form.patchValue({
      starts_at_date: '',
      starts_at_time: '',
      link_url: '/shop?campaign=homepage',
    });

    fixture.componentInstance.submit();

    expect(api.createRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        link_url: '/shop?campaign=homepage',
        starts_at: null,
        ends_at: new Date('2026-09-10T11:00').toISOString(),
      }),
      expect.anything(),
    );
  });

  it('preserves the seconds of unchanged schedules and explicitly clears a removed boundary', () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    api.show.mockReturnValueOnce(
      of({
        tenant_id: 51,
        placement: BannerPlacement.HOMEPAGE_HERO,
        is_active: 1,
        starts_at: '2026-09-10T16:00:41Z',
        ends_at: '2026-09-10T17:00:52Z',
        translations: { en: { title: 'Sale' }, ar: { title: 'تخفيضات' } },
      }),
    );
    params.next(convertToParamMap({ id: '7' }));
    const component = fixture.componentInstance;
    component.form.patchValue({ en: { title: 'Updated sale' } });

    component.submit();

    const unchangedSchedulePayload = api.updateRecord.mock.calls[0]?.[1];
    expect(unchangedSchedulePayload).not.toHaveProperty('starts_at');
    expect(unchangedSchedulePayload).not.toHaveProperty('ends_at');

    component.form.patchValue({ ends_at_date: '', ends_at_time: '' });
    component.submit();

    const clearedSchedulePayload = api.updateRecord.mock.calls[1]?.[1];
    expect(clearedSchedulePayload).not.toHaveProperty('starts_at');
    expect(clearedSchedulePayload).toHaveProperty('ends_at', null);
  });

  it.each([
    '//example.com/sale',
    'https://username@example.com/sale',
    'https://example.com/sale today',
    '/\\example.com/sale',
  ])('blocks a destination the storefront will reject: %s', (link) => {
    validForm();
    fixture.componentInstance.form.controls.link_url.setValue(link);

    fixture.componentInstance.submit();

    expect(api.createRecord).not.toHaveBeenCalled();
    expect(fixture.componentInstance.controlError('link_url')).toBe('banners.form.errors.linkUrl');
  });

  it('uses the product-style tabbed translation editor with isolated locale direction', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.translatable-input__tabs')).not.toBeNull();
    expect(host.querySelectorAll('.translatable-input__tab-label')).toHaveLength(2);
    // Material mounts only the active tab's body, so each locale is asserted on
    // the tab that owns it. Direction lives on the VALUE inputs (Arabic content
    // types RTL), never on the panel — a panel-level dir would force the Arabic
    // UI labels LTR too.
    expect(panelDirections()).toEqual({ panelHasDir: false, inputDirs: ['ltr'] });

    selectTab(1);

    expect(panelDirections()).toEqual({ panelHasDir: false, inputDirs: ['rtl'] });
  });

  /** The mounted locale panel: whether it carries `dir`, and its inputs' `dir`. */
  function panelDirections(): { panelHasDir: boolean; inputDirs: string[] } {
    const host = fixture.nativeElement as HTMLElement;
    const panel = host.querySelector('.translatable-input__panel');
    expect(panel).not.toBeNull();

    const inputs = Array.from(panel!.querySelectorAll<HTMLInputElement>('input'));
    expect(inputs.length).toBeGreaterThan(0);

    return {
      panelHasDir: panel!.hasAttribute('dir'),
      inputDirs: [...new Set(inputs.map((input) => input.getAttribute('dir') ?? ''))],
    };
  }

  function selectTab(index: number): void {
    const tabs = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '.translatable-input__tabs .mat-mdc-tab',
    );
    const tab = tabs[index];
    expect(tab).toBeDefined();
    tab!.click();
    fixture.detectChanges();
  }

  function validForm(): void {
    fixture.componentInstance.form.patchValue({
      tenant_id: 51,
      en: { title: 'Homepage campaign' },
      ar: { title: 'حملة الصفحة الرئيسية' },
      placement: BannerPlacement.HOMEPAGE_HERO,
      link_url: 'https://example.com/promo',
      sort_order: 1,
      starts_at_date: '2026-09-10',
      starts_at_time: '10:00',
      ends_at_date: '2026-09-10',
      ends_at_time: '11:00',
    });
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function page<T>(items: T[]) {
  return {
    items,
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
