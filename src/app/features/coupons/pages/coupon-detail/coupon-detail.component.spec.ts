import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CouponType } from '@domain/enums/coupon-type';
import { Coupon } from '@domain/models/coupon.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CouponsApiService } from '../../services/coupons-api.service';
import { CouponDetailComponent } from './coupon-detail.component';

describe('CouponDetailComponent', () => {
  let fixture: ComponentFixture<CouponDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  function configure(response: Coupon) {
    api = { show: vi.fn(() => of(response)) };

    TestBed.configureTestingModule({
      imports: [CouponDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: CouponsApiService, useValue: api },
        // The tenant fact resolves its name through the session lookup.
        {
          provide: TenantsApiService,
          useValue: {
            listDropdown: () =>
              of({
                items: [{ id: 7, name: 'Zumra Food' }],
                pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1 },
              }),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '5' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: {
              paramMap: convertToParamMap({ id: '5' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CouponDetailComponent);
    fixture.detectChanges();
  }

  it('loads the coupon through the show endpoint', () => {
    configure(coupon());
    expect(api.show).toHaveBeenCalledWith(5);
    expect(fixture.componentInstance.record()?.code).toBe('SAVE10');
  });

  /**
   * The show response rides the products/categories loads, so the restriction
   * chips read the enriched names (with the id as the shared muted reference)
   * instead of a wall of bare `#id` links.
   */
  it('renders the restriction chips with the enriched names over muted ids', () => {
    configure({
      ...coupon(),
      restricted_products: [
        { id: 310, name: 'Linen Shirt' },
        { id: 311, name: null },
      ],
      restricted_categories: [{ id: 41, name: 'Apparel' }],
    });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Linen Shirt');
    expect(text).toContain('Apparel');
    // No name on the wire → the muted `#id` remains the readable fallback.
    expect(text).toContain('#311');
  });

  /** Older payloads carry only the id arrays — the chips degrade, not break. */
  it('falls back to the raw restriction ids through the shared muted label', () => {
    configure({ ...coupon(), product_ids: [401], category_ids: [402] });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('#401');
    expect(text).toContain('#402');
    expect(fixture.componentInstance.restrictedProducts().map((item) => item.id)).toEqual([401]);
    expect(fixture.componentInstance.restrictedCategories().map((item) => item.id)).toEqual([402]);
  });
});

function coupon(): Coupon {
  return {
    id: 5,
    tenant_id: 7,
    code: 'SAVE10',
    type: CouponType.PERCENTAGE,
    value: '10.00',
    min_order_amount: null,
    max_discount_amount: null,
    usage_limit_global: null,
    usage_limit_per_user: null,
    used_count: 0,
    is_active: 1,
    is_stackable: false,
    first_order_only: false,
    starts_at: null,
    ends_at: null,
    created_at: '2026-09-01T10:00:00+00:00',
    updated_at: '2026-09-01T10:00:00+00:00',
    redemptions_count: 0,
    translations: {
      en: { name: 'Save 10%', slug: 'save-10', description: null },
      ar: { name: 'خصم ١٠٪', slug: 'خصم-١٠', description: null },
    },
  };
}
