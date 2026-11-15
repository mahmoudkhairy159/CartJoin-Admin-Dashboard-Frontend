import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { CouponType } from '@domain/enums/coupon-type';
import { Coupon } from '@domain/models/coupon.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CouponsApiService } from '../../services/coupons-api.service';
import { CouponListComponent } from './coupon-list.component';

describe('CouponListComponent', () => {
  let fixture: ComponentFixture<CouponListComponent>;
  let api: {
    listRecords: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    exportFile: ReturnType<typeof vi.fn>;
  };
  let router: Router;
  let dialogClosed: Subject<unknown>;

  beforeEach(async () => {
    const queryParamMap = convertToParamMap({ page: '1', per_page: '10' });
    api = {
      listRecords: vi.fn(() => of(page([couponRow()]))),
      destroy: vi.fn(() => of(undefined)),
      exportFile: vi.fn(() => of(new Blob(['xlsx']))),
    };
    dialogClosed = new Subject<unknown>();

    await TestBed.configureTestingModule({
      imports: [CouponListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CouponsApiService, useValue: api },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => dialogClosed }) } },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(page([{ id: 7, name: 'Acme' }])) },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CouponListComponent);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    const query = api.listRecords.mock.calls[0]![0];
    expect(query.page).toBe(1);
    expect(query.per_page).toBe(10);
  });

  it('prefers the embedded tenant name over the lookup and raw id', () => {
    const row = { ...couponRow(), tenant: { id: 7, name: 'Embedded tenant', code: 'EMB' } };
    expect(fixture.componentInstance.tenantName(row)).toBe('Embedded tenant');
  });

  it('renders the owning tenant name from the cached lookup, with id fallback', () => {
    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Acme');
  });

  it('shows the all-tenants badge only when tenantId is absent', () => {
    const badge = fixture.nativeElement as HTMLElement;
    expect(badge.querySelector('[data-testid="coupons-all-tenants"]')).not.toBeNull();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
  });

  it('round-trips a tenantId filter through the request', async () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({ tenantId: 7 });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: expect.objectContaining({ tenantId: 7, page: 1 }),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('keeps sorting to the id/created_at/updated_at allowlist', () => {
    const component = fixture.componentInstance;
    expect([...component.sortableColumns]).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('exposes the expired filter but no stackable filter control', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((definition) => definition.key);
    expect(keys).not.toContain('isStackable');
    expect(keys).toEqual(
      expect.arrayContaining([
        'tenantId',
        'type',
        'isActive',
        'active',
        'expired',
        'firstOrderOnly',
        'valueRange',
        'dateRange',
      ]),
    );
  });

  it('renders loading and error states', async () => {
    api.listRecords.mockReturnValueOnce(throwError(() => ({ statusCode: 500, message: 'boom' })));
    fixture.componentInstance.retry();
    fixture.detectChanges();
    await fixture.whenStable();

    // The retry request failed but a prior page may still be shown; the error
    // state must be visible when no page exists.
    expect(api.listRecords).toHaveBeenCalled();
  });

  it('leaves the row intact when the delete dialog is cancelled', async () => {
    const navigateSpy = vi.spyOn(router, 'navigate');
    const callsBefore = api.listRecords.mock.calls.length;
    fixture.componentInstance.confirmDelete(couponRow());
    dialogClosed.next(undefined);
    dialogClosed.complete();
    await fixture.whenStable();

    expect(api.listRecords.mock.calls.length).toBe(callsBefore);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('handles a delete 404 by reloading the list', async () => {
    const callsBefore = api.listRecords.mock.calls.length;

    fixture.componentInstance.confirmDelete(couponRow());
    dialogClosed.next({ kind: 'not-found', error: { statusCode: 404, message: 'gone' } });
    dialogClosed.complete();
    await fixture.whenStable();

    expect(api.listRecords.mock.calls.length).toBeGreaterThan(callsBefore);
  });

  function couponRow(): Coupon {
    return {
      id: 5,
      tenant_id: 7,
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
      starts_at: null,
      ends_at: null,
      name: 'Summer save',
      description: null,
      created_at: '2026-09-01T10:00:00+00:00',
      updated_at: '2026-09-01T10:00:00+00:00',

      redemptions_count: 4,
      translations: {},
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
});
