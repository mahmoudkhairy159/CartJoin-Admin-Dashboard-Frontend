import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { CouponRedemptionStatus } from '@domain/enums/coupon-redemption-status';
import { CouponType } from '@domain/enums/coupon-type';
import { Coupon, CouponRedemption } from '@domain/models/coupon.model';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CouponsApiService } from '../../services/coupons-api.service';
import { CouponRedemptionsComponent } from './coupon-redemptions.component';

describe('CouponRedemptionsComponent', () => {
  let fixture: ComponentFixture<CouponRedemptionsComponent>;
  let api: {
    show: ReturnType<typeof vi.fn>;
    listRedemptions: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  /** `extraProviders` lets one test mount the component as an embedded tab. */
  async function configure(extraProviders: unknown[] = []): Promise<void> {
    const queryParamMap = convertToParamMap({ page: '2', per_page: '10', status: 'pending' });
    api = {
      show: vi.fn(() => of(coupon())),
      listRedemptions: vi.fn(() => of(page([redemption()]))),
    };

    await TestBed.configureTestingModule({
      imports: [CouponRedemptionsComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CouponsApiService, useValue: api },

        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '5' })),
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { paramMap: convertToParamMap({ id: '5' }), queryParamMap },
          },
        },
        ...(extraProviders as []),
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();

    fixture = TestBed.createComponent(CouponRedemptionsComponent);
    router = TestBed.inject(Router);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads server-side filters and pagination with no sorting fields', () => {
    expect(api.listRedemptions).toHaveBeenCalledWith(5, {
      page: 2,
      per_page: 10,
      status: CouponRedemptionStatus.PENDING,
    });
    expect(
      fixture.componentInstance.filterDefinitions().map((definition) => definition.key),
    ).toEqual(['userId', 'orderId', 'status', 'amountRange', 'dateRange']);
    expect('sortBy' in fixture.componentInstance).toBe(false);
  });

  it('keeps the generated string-backed status and nullable user/order IDs', () => {
    const item = fixture.componentInstance.page()?.items[0];
    expect(item?.status).toBe(CouponRedemptionStatus.PENDING);
    expect(item?.user_id).toBeNull();
    expect(item?.order_id).toBeNull();
    expect(item?.discount_amount).toBe('12.3400');

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('12.3400');
    expect(text).toContain('coupons.redemptions.noUser');
    expect(text).toContain('coupons.redemptions.noOrder');
  });

  /**
   * The redemption list always eager-loads the user, so the name leads and the
   * id drops to the shared muted `#id` reference — never a bare `#id` row.
   */
  it('promotes the eager-loaded redemption user name over the raw id', async () => {
    fixture.destroy();
    api.listRedemptions.mockReturnValueOnce(
      of(
        page([
          {
            ...redemption(),
            id: 31,
            user_id: 21,
            user: { id: 21, name: 'Amira Hassan', email: 'amira@example.com' },
          },
        ]),
      ),
    );
    fixture = TestBed.createComponent(CouponRedemptionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Amira Hassan');
    expect(text).not.toContain('#21');
    expect(text).not.toContain('coupons.redemptions.noUser');
  });

  it('round-trips supported filters through URL-backed navigation', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({
      userId: '9',
      orderId: '12',
      amountRange: '10.00,20.00',
      dateRange: '2026-08-01,2026-09-01',
    });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: expect.objectContaining({
        userId: 9,
        orderId: 12,
        amountRange: ['10.00', '20.00'],
        dateRange: ['2026-08-01', '2026-09-01'],
        page: 1,
      }),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('renders the empty state', async () => {
    api.listRedemptions.mockReturnValueOnce(of(page([])));
    fixture.componentInstance.retry();
    fixture.detectChanges();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'coupons.redemptions.filteredEmpty.title',
    );
  });

  it('renders the coupon not-found state without navigating away', async () => {
    fixture.destroy();
    api.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'not found' })));
    fixture = TestBed.createComponent(CouponRedemptionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'coupons.detail.notFound.title',
    );
  });

  it('renders the redemption list error state', async () => {
    fixture.destroy();
    api.listRedemptions.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'failed' })),
    );
    fixture = TestBed.createComponent(CouponRedemptionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'coupons.redemptions.error.title',
    );
  });

  /**
   * As the coupon detail page's Redemptions tab the coupon is already resolved
   * and on screen, so the embedded copy must not re-request it or repeat the
   * standalone chrome that links back to the page it is already on.
   */
  it('drops the duplicate coupon request and back-link when embedded as a related tab', async () => {
    fixture.destroy();
    TestBed.resetTestingModule();
    await configure([{ provide: RELATED_LIST_SCOPE, useValue: {} }]);
    fixture = TestBed.createComponent(CouponRedemptionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.embedded).toBe(true);
    expect(api.show).not.toHaveBeenCalled();
    expect(api.listRedemptions).toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'coupons.actions.backToCoupon',
    );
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
    used_count: 1,
    is_active: 1,
    is_stackable: false,
    first_order_only: false,
    starts_at: null,
    ends_at: null,
    created_at: '2026-09-01T10:00:00+00:00',
    updated_at: '2026-09-01T10:00:00+00:00',
  };
}

function redemption(): CouponRedemption {
  return {
    id: 30,
    coupon_id: 5,
    tenant_id: 7,
    user_id: null,
    order_id: null,
    discount_amount: '12.3400',
    status: CouponRedemptionStatus.PENDING,
    created_at: '2026-09-01T10:00:00+00:00',
  };
}

function page<T>(items: T[]) {
  return {
    items,
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}
