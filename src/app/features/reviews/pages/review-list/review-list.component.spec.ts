import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ToastService } from '@core/notifications/toast.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { ReviewListComponent } from './review-list.component';

describe('ReviewListComponent', () => {
  let fixture: ComponentFixture<ReviewListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn>; hide: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let confirmed: boolean;

  function configure(rows: readonly Review[] = [reviewRow()]) {
    const queryParamMap = convertToParamMap({ page: '1' });
    confirmed = true;

    // Models the backend honestly: `hide()` transitions the row's status and
    // returns it; the row is never removed from the collection, so the reload
    // that follows still finds it — now `hidden`.
    let serverRows: Review[] = rows.map((row) => ({ ...row }));

    api = {
      listRecords: vi.fn(() => of(page(serverRows))),
      hide: vi.fn((id: number) => {
        serverRows = serverRows.map((row) =>
          row.id === id ? { ...row, status: ReviewStatus.HIDDEN } : row,
        );
        return of(serverRows.find((row) => row.id === id)!);
      }),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(confirmed) })) };

    return TestBed.configureTestingModule({
      imports: [ReviewListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ReviewsApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: UsersApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 12, name: 'Sam' }])) },
        },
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
  }

  async function create(
    rows?: readonly Review[],
    permissions: readonly PermissionKey[] = ALL_PERMISSIONS,
  ) {
    TestBed.resetTestingModule();
    await configure(rows);
    signInWith(permissions);
    const created = TestBed.createComponent(ReviewListComponent);
    created.detectChanges();
    return created;
  }

  beforeEach(async () => {
    await configure();
    signInWith(ALL_PERMISSIONS);
    fixture = TestBed.createComponent(ReviewListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  it('offers exactly the filters ReviewFilter implements', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual([
      'status',
      'tenantId',
      'userId',
      'productId',
      'rating',
      'isVerifiedPurchase',
      'dateRange',
    ]);
  });

  /** `listGlobal()` paginates a fixed `latest()` builder. */
  it('exposes no sort affordance and honours the server page sizes', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('th.mat-sort-header:not(.mat-sort-header-disabled)').length).toBe(
      0,
    );
    expect(host.querySelector('[data-testid="filter-sort-field"]')).toBeNull();
  });

  /**
   * Three routes exist: index, show, and a destroy that hides. Nothing else may
   * appear on this screen, and a future refactor that adds one should fail here.
   */
  it('renders no approve, edit, create, export or bulk control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('[data-testid="create-review"]')).toBeNull();
    expect(host.querySelector('[data-testid^="edit-review"]')).toBeNull();
    expect(host.querySelector('[data-testid^="approve-review"]')).toBeNull();
    expect(host.querySelector('[data-testid^="reject-review"]')).toBeNull();
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    expect(host.textContent).not.toContain('export.');
    expect(host.textContent).not.toContain('reviews.actions.approve');
    expect(host.textContent).not.toContain('reviews.actions.edit');
  });

  it('badges the cross-tenant scope while no tenant filter is set', () => {
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="review-all-tenants"]'),
    ).not.toBeNull();
  });

  /**
   * `listGlobal()` eager-loads product/user, so the product and reviewer
   * columns lead with the payload name; the muted `#id` covers a soft-deleted
   * product and pre-refresh payloads (no FK on `reviews.product_id`).
   */
  it('leads the product and reviewer cells with the payload names', () => {
    const columns = fixture.componentInstance.columns();
    const product = columns.find((column) => column.key === 'product_id')!.referenceName!;
    const reviewer = columns.find((column) => column.key === 'user_id')!.referenceName!;

    expect(product({ ...reviewRow(), product_name: 'Trail Shoes' })).toBe('Trail Shoes');
    expect(product(reviewRow())).toBeNull();
    expect(reviewer({ ...reviewRow(), user_name: 'Sam' })).toBe('Sam');
    expect(reviewer(reviewRow())).toBeNull();
  });

  describe('the hide action', () => {
    function openRowMenu(target = fixture) {
      const host = target.nativeElement as HTMLElement;
      (host.querySelector('[data-testid="review-row-menu-501"]') as HTMLButtonElement).click();
      target.detectChanges();
    }

    it('goes through the destructive confirm dialog before calling the API', () => {
      openRowMenu();
      (document.querySelector('[data-testid="hide-review-501"]') as HTMLButtonElement).click();

      expect(dialog.open).toHaveBeenCalled();
      const data = dialog.open.mock.calls[0]![1].data;
      expect(data.destructive).toBe(true);
      expect(data.title).toBe('reviews.hide.title');
      // The body has to say that the reversal is tenant-side only.
      expect(data.body).toBe('reviews.hide.prompt');
      expect(api.hide).toHaveBeenCalledWith(501);
    });

    it('does not call the API when the dialog is dismissed', () => {
      confirmed = false;
      openRowMenu();
      (document.querySelector('[data-testid="hide-review-501"]') as HTMLButtonElement).click();

      expect(dialog.open).toHaveBeenCalled();
      expect(api.hide).not.toHaveBeenCalled();
    });

    /**
     * DELETE is a status transition, not a deletion: the row must stay on
     * screen and flip to `hidden`, never disappear.
     */
    it('keeps the row and updates its status from the 200 response', async () => {
      openRowMenu();
      (document.querySelector('[data-testid="hide-review-501"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      const rows = fixture.componentInstance.page()?.items ?? [];
      expect(rows).toHaveLength(1);
      expect(rows[0]?.id).toBe(501);
      expect(rows[0]?.status).toBe(ReviewStatus.HIDDEN);
    });

    it('is absent on an already-hidden row — there is no un-hide endpoint', async () => {
      const scoped = await create([{ ...reviewRow(), status: ReviewStatus.HIDDEN }]);
      const host = scoped.nativeElement as HTMLElement;
      (host.querySelector('[data-testid="review-row-menu-501"]') as HTMLButtonElement).click();
      scoped.detectChanges();

      expect(document.querySelector('[data-testid="hide-review-501"]')).toBeNull();
      expect(document.querySelector('[data-testid="view-review-501"]')).not.toBeNull();
    });

    it('is hidden without the reviews.reject grant', async () => {
      const scoped = await create(undefined, ['reviews.show']);
      const host = scoped.nativeElement as HTMLElement;
      (host.querySelector('[data-testid="review-row-menu-501"]') as HTMLButtonElement).click();
      scoped.detectChanges();

      expect(document.querySelector('[data-testid="hide-review-501"]')).toBeNull();
    });

    /**
     * A 403 is a permission error, not a session error: it is toasted and the
     * operator stays signed in (CLAUDE.md hard rule 4).
     */
    it('toasts a 403 and does not sign the operator out', () => {
      const toast = TestBed.inject(ToastService);
      const session = TestBed.inject(SessionStore);
      const error = vi.spyOn(toast, 'error').mockImplementation(() => undefined);
      api.hide.mockReturnValue(
        throwError(() => ({ statusCode: 403, message: 'Forbidden.' }) as ApiError),
      );

      openRowMenu();
      (document.querySelector('[data-testid="hide-review-501"]') as HTMLButtonElement).click();

      expect(error).toHaveBeenCalledWith('Forbidden.');
      expect(session.admin()).not.toBeNull();
      expect(session.credential()?.token).toBe('token');
    });
  });

  describe('untrusted shopper input', () => {
    it('renders review text escaped inside a bidi-isolated element', async () => {
      const scoped = await create([
        {
          ...reviewRow(),
          title: '<script>alert(1)</script>',
          body: '<img src=x onerror=alert(1)>',
        },
      ]);
      const host = scoped.nativeElement as HTMLElement;

      const title = host.querySelector('bdi.review-list__title');
      expect(title?.getAttribute('dir')).toBe('auto');
      // Angular interpolation escapes; markup in a review must never become DOM.
      expect(title?.textContent?.trim()).toBe('<script>alert(1)</script>');
      expect(host.querySelector('script')).toBeNull();
      expect(host.querySelector('img[src="x"]')).toBeNull();
    });

    it('falls back to a readable headline when the title is null', () => {
      const component = fixture.componentInstance;
      expect(component.headline({ ...reviewRow(), title: null, body: 'Broke on day two' })).toBe(
        'Broke on day two',
      );
      expect(component.headline({ ...reviewRow(), title: null, body: null })).toBe(
        'reviews.emptyValue',
      );
    });
  });

  describe('rejected versus hidden', () => {
    /**
     * `REJECTED (3)` is the tenant's outcome, `HIDDEN (4)` is the platform's.
     * They must differ in colour, icon and words — this is the point of the
     * screen.
     */
    it('renders the two negative states distinctly', async () => {
      const rejected = await create([{ ...reviewRow(), status: ReviewStatus.REJECTED }]);
      const rejectedHost = rejected.nativeElement as HTMLElement;
      const rejectedIcon = rejectedHost.querySelector('.review-list__status-icon');
      const rejectedChip = rejectedHost.querySelector('app-status-chip .badge');

      expect(rejectedIcon?.classList.contains('ri-close-circle-line')).toBe(true);
      expect(rejectedIcon?.classList.contains('is-platform')).toBe(false);
      expect(rejectedChip?.classList.contains('outOfStock')).toBe(false);
      expect(rejectedHost.textContent).toContain('reviews.statusActor.tenant');

      const hidden = await create([{ ...reviewRow(), status: ReviewStatus.HIDDEN }]);
      const hiddenHost = hidden.nativeElement as HTMLElement;
      const hiddenIcon = hiddenHost.querySelector('.review-list__status-icon');
      const hiddenChip = hiddenHost.querySelector('app-status-chip .badge');

      expect(hiddenIcon?.classList.contains('ri-eye-off-line')).toBe(true);
      expect(hiddenIcon?.classList.contains('is-platform')).toBe(true);
      expect(hiddenChip?.classList.contains('outOfStock')).toBe(true);
      expect(hiddenHost.textContent).toContain('reviews.statusActor.platform');
    });
  });
});

const ALL_PERMISSIONS: readonly PermissionKey[] = ['reviews.show', 'reviews.reject'];

function page(items: readonly Review[]) {
  return {
    items: [...items],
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

function dropdown(items: readonly { id: number; name: string }[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: items.length,
    },
  };
}

function reviewRow(): Review {
  return {
    id: 501,
    product_id: 77,
    user_id: 12,
    rating: 2,
    title: 'حذاء رديء',
    body: 'تمزق بعد أسبوع.',
    status: ReviewStatus.APPROVED,
    status_label: 'review::app.review-status.approved',
    is_verified_purchase: true,
    helpful_count: 3,
    created_at: '2026-08-30T10:04:11+00:00',
    updated_at: '2026-08-30T10:04:11+00:00',
  };
}
