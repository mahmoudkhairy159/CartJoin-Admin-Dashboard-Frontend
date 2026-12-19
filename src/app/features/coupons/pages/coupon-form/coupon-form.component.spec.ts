import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { CouponType } from '@domain/enums/coupon-type';
import { Coupon } from '@domain/models/coupon.model';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { ProductsApiService } from '@features/products/services/products-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CouponsApiService } from '../../services/coupons-api.service';
import { CouponFormComponent } from './coupon-form.component';

describe('CouponFormComponent', () => {
  let fixture: ComponentFixture<CouponFormComponent>;
  let api: {
    show: ReturnType<typeof vi.fn>;
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    const paramMap = convertToParamMap({});
    api = {
      show: vi.fn(() => of(coupon())),
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [CouponFormComponent],
      providers: [
        provideRouter([{ path: 'coupons', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CouponsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(page([])) },
        },
        {
          provide: ProductsApiService,
          useValue: { listRecords: () => of(page([])) },
        },
        {
          provide: CategoriesApiService,
          useValue: { dropdown: () => of(page([])) },
        },
        {
          provide: CurrencyLookupService,
          useValue: {
            activeCurrencies: () => of(page([])),
            codes: () => of(new Map<number, string>([[41, 'EGP']])),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(paramMap),
            snapshot: { paramMap, queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CouponFormComponent);
    fixture.detectChanges();
  });

  it('uses embedded restriction names even when the current lookup page is empty', async () => {
    api.show.mockReturnValueOnce(
      of({
        ...coupon(),
        restricted_products: [
          { id: 1, name: 'Receipt printer' },
          { id: 2, name: 'Counter display' },
        ],
        restricted_categories: [{ id: 3, name: 'Shop supplies' }],
      }),
    );
    await enterEditMode();
    const chips = fixture.nativeElement.querySelectorAll('.entity-multi-picker__chip bdi');
    expect(Array.from(chips, (chip) => (chip as HTMLElement).textContent?.trim())).toEqual([
      'Receipt printer',
      'Counter display',
      'Shop supplies',
    ]);
  });

  it.each([
    { id: 72, embedded: { id: 72, code: 'EUR', symbol: '€' }, code: 'EUR' },
    { id: 41, embedded: null, code: 'EGP' },
  ])(
    'shows the saved currency $code outside the active options',
    async ({ id, embedded, code }) => {
      api.show.mockReturnValueOnce(
        of({ ...coupon(), type: CouponType.FIXED, currency_id: id, currency: embedded }),
      );

      await enterEditMode();
      const host = fixture.nativeElement as HTMLElement;
      const currencyField = host.querySelector<HTMLInputElement>(
        'app-entity-select[formcontrolname="currency_id"] input',
      );
      expect(currencyField?.value).toBe(code);
      expect(host.querySelector('[mattextsuffix]')?.textContent?.trim()).toBe(code);
      expect(fixture.componentInstance.form.controls.currency_id.value).toBe(id);
    },
  );

  it('blocks a percentage over 100 client-side before any request', () => {
    const component = fixture.componentInstance;
    component.form.patchValue({
      tenant_id: 7,
      code: 'SAVE10',
      type: CouponType.PERCENTAGE,
      value: '150',
      en: { name: 'Save' },
      ar: { name: 'وفّر' },
    });

    component.submit();
    fixture.detectChanges();

    expect(api.createRecord).not.toHaveBeenCalled();
    expect(text()).toContain('coupons.form.errors.percentageOverflow');
  });

  it('maps a duplicate-code 422 onto the code field', () => {
    api.createRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'Validation Error',
        errors: { code: ['The code has already been taken.'] },
      })),
    );
    validCreateForm();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(text()).toContain('The code has already been taken.');
  });

  it('maps dotted translation errors and indexed restriction errors', () => {
    api.createRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'Validation Error',
        errors: {
          'en.name': ['The English name is required.'],
          'product_ids.0': ['The selected product is invalid.'],
        },
      })),
    );
    validCreateForm();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(text()).toContain('The English name is required.');
    expect(text()).toContain('The selected product is invalid.');
  });

  it('blocks a schedule where the end does not strictly follow the start', () => {
    const component = fixture.componentInstance;
    validCreateForm();
    component.form.patchValue({
      starts_at_date: '2026-09-10',
      starts_at_time: '09:00',
      ends_at_date: '2026-09-10',
      ends_at_time: '09:00',
    });

    component.submit();
    fixture.detectChanges();

    expect(api.createRecord).not.toHaveBeenCalled();
    expect(text()).toContain('coupons.form.errors.period');
  });

  it('create payload uppercases the code and sends 0|1 flags', () => {
    validCreateForm({ code: ' save10 ' });

    fixture.componentInstance.submit();

    expect(api.createRecord).toHaveBeenCalledTimes(1);
    const payload = api.createRecord.mock.calls[0]![0] as Record<string, unknown>;
    expect(payload['code']).toBe('SAVE10');
    expect(payload['is_active']).toBe(1);
    expect(payload['first_order_only']).toBe(1);
  });

  it('keeps the owning tenant read-only and preserves its restrictions when editing', async () => {
    await enterEditMode();
    const component = fixture.componentInstance;

    expect(component.form.controls.tenant_id.disabled).toBe(true);
    expect(component.form.controls.tenant_id.value).toBe(7);

    component.form.controls.code.setValue('UPDATED');
    component.submit();

    expect(api.updateRecord).toHaveBeenCalledTimes(1);
    expect(api.updateRecord.mock.calls[0]![1]).toEqual({ code: 'UPDATED' });
  });

  /**
   * `Coupon::$casts` marks `first_order_only` boolean, so the API sends
   * `true`, not `1`. Comparing against `1` silently reset the toggle off and
   * an unrelated edit would then turn the restriction off on the server.
   */
  it('hydrates the boolean first_order_only flag from the API', async () => {
    await enterEditMode();
    const component = fixture.componentInstance;

    expect(component.form.controls.first_order_only.value).toBe(true);

    component.submit();
    const payload = api.updateRecord.mock.calls[0]![1] as Record<string, unknown>;
    expect('first_order_only' in payload).toBe(false);
  });

  it('an untouched edit sends an empty sparse payload', async () => {
    await enterEditMode();

    fixture.componentInstance.submit();
    await fixture.whenStable();

    expect(api.updateRecord).toHaveBeenCalledTimes(1);
    const payload = api.updateRecord.mock.calls[0]![1] as Record<string, unknown>;
    expect(Object.keys(payload).length).toBe(0);
  });

  function validCreateForm(overrides: Record<string, unknown> = {}): void {
    fixture.componentInstance.form.patchValue({
      tenant_id: 7,
      code: 'SAVE10',
      type: CouponType.PERCENTAGE,
      value: '10',
      first_order_only: true,
      en: { name: 'Save' },
      ar: { name: 'وفّر' },
      ...overrides,
    });
  }

  /**
   * Re-enters edit mode by pushing an id-carrying paramMap through the stub's
   * Subject; the component's constructor subscription reloads the record.
   */
  async function enterEditMode(): Promise<void> {
    const route = TestBed.inject(ActivatedRoute) as unknown as {
      paramMap: { next: (value: unknown) => void };
    };
    route.paramMap.next(convertToParamMap({ id: '5' }));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function coupon(): Coupon {
  return {
    id: 5,
    tenant_id: 7,
    tenant: { id: 7, name: 'Northstar', code: 'TEN007' },
    currency_id: 41,
    currency: { id: 41, code: 'EGP', symbol: 'E£' },
    code: 'SAVE10',
    type: CouponType.PERCENTAGE,
    value: '10.00',
    min_order_amount: null,
    max_discount_amount: null,
    usage_limit_global: 100,
    usage_limit_per_user: 1,
    used_count: 4,
    is_active: 1,
    is_stackable: false,
    first_order_only: true,
    // Server wire format: toISO8601String() emits +00:00, not .000Z.
    starts_at: '2026-09-10T06:00:00+00:00',
    ends_at: '2026-09-12T14:30:00+00:00',
    name: 'Save',
    description: null,
    created_at: '2026-09-01T10:00:00+00:00',
    updated_at: '2026-09-01T10:00:00+00:00',
    product_ids: [1, 2],
    category_ids: [3],
    translations: {
      en: { name: 'Save', slug: 'save', description: null },
      ar: { name: 'وفّر', slug: 'save-ar', description: null },
    },
  };
}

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
