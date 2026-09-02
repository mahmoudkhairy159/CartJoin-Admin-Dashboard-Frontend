import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { Brand } from '@domain/models/brand.model';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { BrandsApiService } from '../../services/brands-api.service';
import { BrandDetailComponent } from './brand-detail.component';

describe('BrandDetailComponent', () => {
  let fixture: ComponentFixture<BrandDetailComponent>;

  beforeEach(async () => {
    const paramMap = convertToParamMap({ id: '9' });

    await TestBed.configureTestingModule({
      imports: [BrandDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: BrandsApiService,
          useValue: {
            show: () => of(brandDetail()),
            destroy: () => of(undefined),
            toggleActive: () => of(undefined),
          },
        },
        { provide: TenantLookup, useValue: { nameFor: () => 'Zumra Food' } },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            paramMap: of(paramMap),
            snapshot: { paramMap },
          },
        },
      ],
    }).compileComponents();

    signInWith(['brands.show', 'brands.update', 'brands.destroy']);
  });

  it('presents the logo and brand metadata in one responsive overview', () => {
    create();

    const overview = query('.entity-detail__overview');
    expect(overview).not.toBeNull();
    expect(overview?.querySelector('.entity-detail__media')).not.toBeNull();
    expect(overview?.querySelectorAll('.entity-detail__fact').length).toBeGreaterThanOrEqual(6);
    expect(text()).toContain('Sony');
    expect(text()).toContain('Zumra Food');
  });

  it('renders isolated English and Arabic translation panels', () => {
    create();

    const panels = queryAll('.entity-detail__locale');
    expect(panels).toHaveLength(2);

    const english = query('.entity-detail__locale[lang="en"]');
    const arabic = query('.entity-detail__locale[lang="ar"]');
    expect(english?.textContent).toContain('Sony electronics and entertainment');
    expect(arabic?.textContent).toContain('سوني للإلكترونيات والترفيه');
    expect(english?.querySelectorAll('dd[dir="ltr"], p[dir="ltr"]').length).toBeGreaterThan(0);
    expect(arabic?.querySelectorAll('dd[dir="rtl"], p[dir="rtl"]').length).toBeGreaterThan(0);
    expect(arabic?.querySelectorAll('dt[dir]')).toHaveLength(0);
  });

  function create(): void {
    fixture = TestBed.createComponent(BrandDetailComponent);
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function queryAll(selector: string): NodeListOf<HTMLElement> {
    return fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function brandDetail(): Brand {
  return {
    id: 9,
    tenant_id: 51,
    name: 'Sony',
    slug: 'sony',
    description: 'Sony electronics and entertainment',
    image_url: 'https://example.com/sony.png',
    website_url: 'https://www.sony.com',
    sort_order: 3,
    is_active: 1,
    updated_at: '2026-09-01T09:28:18+00:00',
    created_at: '2026-08-31T09:28:18+00:00',
    translations: {
      en: {
        name: 'Sony',
        slug: 'sony',
        description: 'Sony electronics and entertainment',
      },
      ar: {
        name: 'سوني',
        slug: 'سوني',
        description: 'سوني للإلكترونيات والترفيه',
      },
    },
  };
}
