import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { Category } from '@domain/models/category.model';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { CategoriesApiService } from '../../services/categories-api.service';
import { CategoryDetailComponent } from './category-detail.component';

describe('CategoryDetailComponent', () => {
  let fixture: ComponentFixture<CategoryDetailComponent>;

  beforeEach(async () => {
    const paramMap = convertToParamMap({ id: '1590' });

    await TestBed.configureTestingModule({
      imports: [CategoryDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: CategoriesApiService,
          useValue: {
            show: () => of(categoryDetail()),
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

    signInWith(['categories.show', 'categories.update', 'categories.destroy']);
  });

  it('presents media and category metadata in one responsive overview', () => {
    create();

    const overview = query('.category-detail__overview');
    expect(overview).not.toBeNull();
    expect(overview?.querySelectorAll('.category-detail__media-item')).toHaveLength(2);
    expect(overview?.querySelectorAll('.category-detail__fact').length).toBeGreaterThanOrEqual(6);
    expect(text()).toContain('Gaming Accessories');
    expect(text()).toContain('Zumra Food');
  });

  it('renders isolated English and Arabic translation panels with all localized content', () => {
    create();

    const panels = queryAll('.category-detail__locale');
    expect(panels).toHaveLength(2);

    const english = query('.category-detail__locale[lang="en"]');
    const arabic = query('.category-detail__locale[lang="ar"]');
    expect(english?.textContent).toContain('Gaming Accessories');
    expect(english?.textContent).toContain('Accessories for gaming systems');
    expect(arabic?.textContent).toContain('ملحقات الألعاب');
    expect(arabic?.textContent).toContain('ملحقات لأنظمة الألعاب');
    expect(english?.querySelectorAll('dd[dir="ltr"], p[dir="ltr"]').length).toBeGreaterThan(0);
    expect(arabic?.querySelectorAll('dd[dir="rtl"], p[dir="rtl"]').length).toBeGreaterThan(0);
    expect(arabic?.querySelectorAll('dt[dir]')).toHaveLength(0);
  });

  function create(): void {
    fixture = TestBed.createComponent(CategoryDetailComponent);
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

function categoryDetail(): Category {
  return {
    id: 1590,
    parent_id: 1550,
    name: 'Gaming Accessories',
    slug: 'gaming-accessories',
    description: 'Accessories for gaming systems',
    image_url: 'https://example.com/category.png',
    icon_url: 'https://example.com/category-icon.png',
    sort_order: 4,
    tenant_id: 51,
    is_active: 1,
    updated_at: '2026-09-01T09:28:18+00:00',
    created_at: '2026-08-31T09:28:18+00:00',
    parent: { id: 1550, name: 'Gaming' },
    translations: {
      en: {
        name: 'Gaming Accessories',
        slug: 'gaming-accessories',
        description: 'Accessories for gaming systems',
        meta_title: 'Gaming Accessories',
        meta_description: 'Shop gaming accessories',
      },
      ar: {
        name: 'ملحقات الألعاب',
        slug: 'ملحقات-الألعاب',
        description: 'ملحقات لأنظمة الألعاب',
        meta_title: 'ملحقات الألعاب',
        meta_description: 'تسوق ملحقات الألعاب',
      },
    },
  };
}
