import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { BannerPlacement } from '@domain/enums/banner-placement';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { BannersApiService } from '../../services/banners-api.service';
import { BannerFormComponent } from './banner-form.component';

describe('BannerFormComponent', () => {
  let fixture: ComponentFixture<BannerFormComponent>;
  let api: {
    show: ReturnType<typeof vi.fn>;
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    const paramMap = convertToParamMap({});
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
            paramMap: of(paramMap),
            snapshot: { paramMap, queryParamMap },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BannerFormComponent);
    fixture.detectChanges();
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
