import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Product } from '@domain/models/product.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { ProductsApiService } from '../../services/products-api.service';
import { ProductDetailComponent } from './product-detail.component';

describe('ProductDetailComponent', () => {
  let fixture: ComponentFixture<ProductDetailComponent>;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let productsApi: { show: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '1113' }));
    productsApi = { show: vi.fn(() => of(productDetail())) };

    await TestBed.configureTestingModule({
      imports: [ProductDetailComponent],
      providers: [
        provideRouter([{ path: 'products', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ProductsApiService, useValue: productsApi },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();

    signInWith(['catalog.products.show', 'catalog.products.update']);
  });

  it('shows backend category summaries as links in the Categories tab', async () => {
    signInWith(['catalog.products.show', 'categories.show']);
    productsApi.show.mockReturnValueOnce(
      of({ ...productDetail(), categories: [{ id: 88, name: 'Controllers' }] }),
    );
    queryParamMap$.next(convertToParamMap({ tab: 'categories' }));
    create();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query('a[href="/categories/88"]')?.textContent).toContain('Controllers');
    expect(query('app-paginator')).toBeNull();
  });

  it('presents the product as a compact overview instead of disconnected detail cards', () => {
    create();

    const overview = query('.entity-detail__overview');
    expect(overview).not.toBeNull();
    expect(overview?.querySelector('.entity-detail__media')).not.toBeNull();
    expect(overview?.querySelectorAll('.entity-detail__fact').length).toBeGreaterThanOrEqual(6);
    expect(text()).toContain('DualSense Wireless Controller');
    expect(text()).toContain('Zumra Food');
    expect(text()).toContain('Sony');
  });

  it('groups localized content into distinct English and Arabic panels', () => {
    create();

    const localePanels = queryAll('.entity-detail__locale');
    expect(localePanels).toHaveLength(2);
    expect(query('.entity-detail__locale[lang="en"]')?.textContent).toContain(
      'Wireless controller',
    );
    expect(query('.entity-detail__locale[lang="ar"]')?.textContent).toContain('وحدة تحكم لاسلكية');
  });

  it('keeps interface labels in the dashboard direction and isolates localized values', () => {
    create();

    const englishPanel = query('.entity-detail__locale[lang="en"]');
    const arabicPanel = query('.entity-detail__locale[lang="ar"]');

    expect(englishPanel?.hasAttribute('dir')).toBe(false);
    expect(arabicPanel?.hasAttribute('dir')).toBe(false);
    expect(englishPanel?.querySelectorAll('dd[dir="ltr"]')).toHaveLength(2);
    expect(arabicPanel?.querySelectorAll('dd[dir="rtl"]')).toHaveLength(2);
    expect(arabicPanel?.querySelectorAll('dt[dir]')).toHaveLength(0);
    expect(arabicPanel?.querySelector('p[dir="auto"]')).not.toBeNull();
  });

  it('uses a compact media empty state when the product has no image', () => {
    productsApi.show.mockReturnValueOnce(of({ ...productDetail(), image_url: null }));
    create();

    const emptyMedia = query('.entity-detail__media--empty');
    expect(emptyMedia).not.toBeNull();
    expect(emptyMedia?.querySelector('.ri-image-line')).not.toBeNull();
  });

  function create(): void {
    fixture = TestBed.createComponent(ProductDetailComponent);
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

function productDetail(): Product {
  return {
    id: 1113,
    tenant_id: 53,
    vendor_id: null,
    brand_id: 9,
    type: 1,
    status: 2,
    sku: 'SON-DUALSENSE-WIRELESS-CONTROLLER',
    slug: 'dualsense-wireless-controller',
    image_url: 'https://example.com/controller.png',
    is_featured: false,
    published_at: '2026-01-30T23:28:18+00:00',
    created_at: '2026-09-01T09:28:18+00:00',
    updated_at: '2026-09-01T09:28:18+00:00',
    name: 'DualSense Wireless Controller',
    tenant: { id: 53, name: 'Zumra Food', code: 'TEN053' },
    brand: { id: 9, name: 'Sony' },
    translations: {
      en: {
        name: 'DualSense Wireless Controller',
        slug: 'dualsense-wireless-controller',
        description: 'Wireless controller',
      },
      ar: {
        name: 'وحدة تحكم دوال سنس',
        slug: 'وحدة-تحكم-دوال-سنس',
        description: 'وحدة تحكم لاسلكية',
      },
    },
  };
}
