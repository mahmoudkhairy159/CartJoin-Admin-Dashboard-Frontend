import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { ReviewDetailComponent } from './review-detail.component';

describe('ReviewDetailComponent', () => {
  let fixture: ComponentFixture<ReviewDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn>; hide: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let reason: string | undefined;

  function configure(
    record: Review | Observable<Review | undefined> = reviewRecord(),
    id = '501',
    query: Record<string, string> = {},
  ) {
    const paramMap = convertToParamMap({ id });
    const queryParamMap = convertToParamMap(query);
    reason = 'Policy violation';
    api = {
      show: vi.fn(() => (record instanceof Observable ? record : of({ ...(record as Review) }))),
      hide: vi.fn((reviewId: number) => {
        record = { ...reviewRecord(), id: reviewId, status: ReviewStatus.HIDDEN, revision: 2 };
        return of(record);
      }),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(reason) })) };

    return TestBed.configureTestingModule({
      imports: [ReviewDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ReviewsApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(paramMap),
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { paramMap, queryParamMap },
          },
        },
      ],
    }).compileComponents();
  }

  async function create(
    record?: Review | Observable<Review | undefined>,
    permissions: readonly PermissionKey[] = ALL_PERMISSIONS,
    id?: string,
    query?: Record<string, string>,
  ) {
    TestBed.resetTestingModule();
    await configure(record, id, query);
    signInWith(permissions);
    const created = TestBed.createComponent(ReviewDetailComponent);
    created.detectChanges();
    return created;
  }

  beforeEach(async () => {
    await configure();
    signInWith(ALL_PERMISSIONS);
    fixture = TestBed.createComponent(ReviewDetailComponent);
    fixture.detectChanges();
  });

  it('loads the record and opens on the Overview tab', () => {
    expect(api.show).toHaveBeenCalledWith(501);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.tabs()[0]?.id).toBe('overview');
  });

  /**
   * Three routes exist and none of them writes anything but the hide, so no
   * mutation control may be rendered for the embedded collections either.
   */
  it('renders no edit, approve, reject, reply or image-mutation control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="edit-review"]')).toBeNull();
    expect(host.querySelector('[data-testid="approve-review"]')).toBeNull();
    expect(host.querySelector('[data-testid="reject-review"]')).toBeNull();
    expect(host.querySelector('[data-testid="delete-review"]')).toBeNull();
    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('form')).toBeNull();
    expect(host.textContent).not.toContain('reviews.actions.approve');
    expect(host.textContent).not.toContain('reviews.actions.reply');
    expect(host.textContent).not.toContain('reviews.actions.delete');
  });

  it('exposes the embedded images and responses exactly as the endpoint sent them', () => {
    const component = fixture.componentInstance;
    expect(component.images()).toHaveLength(2);
    expect(component.responses()).toHaveLength(1);
    expect(component.tabs().map((tab) => tab.id)).toEqual(['overview', 'images', 'responses']);
    expect(component.tabs()[1]?.count).toBe(2);
    expect(component.tabs()[2]?.count).toBe(1);
  });

  /**
   * The show endpoint eager-loads `product.translations` and `user`, so the
   * references read as names with the id dropping to the shared muted
   * `#id` reference — never a bare `#id` link.
   */
  it('renders the eager-loaded product and reviewer names as the primary reference text', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Running Shoe');
    expect(host.textContent).toContain('Salma Ahmed');
    expect(host.textContent).not.toContain('#77');
    expect(host.textContent).not.toContain('#12');
  });

  it('keeps unnamed review and related records as quiet references', async () => {
    const scoped = await create({ ...reviewRecord(), product_name: null, user_name: null });
    await scoped.whenStable();
    const host = scoped.nativeElement as HTMLElement;

    expect(
      host.querySelector('app-detail-header a[href="/reviews/501"] .app-reference--muted')
        ?.textContent,
    ).toBe('#501');
    expect(
      host.querySelector('app-entity-link[type="product"] .app-entity-label__id')?.textContent,
    ).toBe('#77');
    expect(
      host.querySelector('app-entity-link[type="user"] .app-entity-label__id')?.textContent,
    ).toBe('#12');
  });

  it('links the product and reviewer when their show grants exist', async () => {
    const scoped = await create(undefined, ['reviews.show', 'catalog.products.show', 'users.show']);
    const host = scoped.nativeElement as HTMLElement;
    expect(host.querySelector('app-entity-link a')).not.toBeNull();
    expect(host.textContent).toContain('Running Shoe');
  });

  describe('untrusted input', () => {
    it('renders title and body escaped inside bidi-isolated elements', async () => {
      const scoped = await create({
        ...reviewRecord(),
        title: '<script>alert(1)</script>',
        body: '<img src=x onerror=alert(1)>',
      });
      const host = scoped.nativeElement as HTMLElement;

      const title = host.querySelector('.review-detail__quote-title bdi');
      const body = host.querySelector('.review-detail__quote-body bdi');
      expect(title?.getAttribute('dir')).toBe('auto');
      expect(body?.getAttribute('dir')).toBe('auto');
      expect(title?.textContent?.trim()).toBe('<script>alert(1)</script>');
      expect(body?.textContent?.trim()).toBe('<img src=x onerror=alert(1)>');
      // Angular interpolation escapes; markup in a review must never become DOM.
      expect(host.querySelector('script')).toBeNull();
      expect(host.querySelector('img[src="x"]')).toBeNull();
    });
  });

  describe('rejected versus hidden', () => {
    it('marks a hidden review as the platform outcome, with the no-un-hide notice', async () => {
      const scoped = await create({ ...reviewRecord(), status: ReviewStatus.HIDDEN });
      const host = scoped.nativeElement as HTMLElement;

      expect(host.querySelector('.review-detail__status-icon')?.classList).toContain('is-platform');
      expect(host.querySelector('[data-testid="review-status-actor"]')?.textContent).toContain(
        'reviews.statusActor.platform',
      );
      expect(host.querySelector('[data-testid="review-hidden-notice"]')).not.toBeNull();
      expect(actionQuery('[data-testid="hide-review"]', host)).toBeNull();
      expect(actionQuery('[data-testid="restore-review"]', host)).not.toBeNull();
    });

    it('marks a rejected review as the tenant outcome and still offers the hide', async () => {
      const scoped = await create({ ...reviewRecord(), status: ReviewStatus.REJECTED });
      const host = scoped.nativeElement as HTMLElement;

      expect(host.querySelector('.review-detail__status-icon')?.classList).not.toContain(
        'is-platform',
      );
      expect(host.querySelector('[data-testid="review-status-actor"]')?.textContent).toContain(
        'reviews.statusActor.tenant',
      );
      expect(host.querySelector('[data-testid="review-hidden-notice"]')).toBeNull();
      expect(actionQuery('[data-testid="hide-review"]', host)).not.toBeNull();
    });
  });

  describe('the hide action', () => {
    it('goes through the destructive confirm dialog and updates the record', () => {
      (
        actionQuery(
          'button[data-testid="hide-review"]',
          fixture.nativeElement as HTMLElement,
        ) as HTMLButtonElement
      ).click();

      expect(dialog.open).toHaveBeenCalled();
      expect(dialog.open.mock.calls[0]![1].data).toBe('hide');
      expect(api.hide).toHaveBeenCalledWith(501, {
        expected_revision: 1,
        reason: 'Policy violation',
      });
      // The record stays on screen; only its status changes.
      expect(fixture.componentInstance.record()?.id).toBe(501);
      expect(fixture.componentInstance.record()?.status).toBe(ReviewStatus.HIDDEN);
      expect(fixture.componentInstance.status()).toBe('ready');
    });

    it('is hidden without the reviews.reject grant', async () => {
      const scoped = await create(undefined, ['reviews.show']);
      expect(
        (scoped.nativeElement as HTMLElement).querySelector('[data-testid="hide-review"]'),
      ).toBeNull();
    });

    /** 403 is a permission error, not a session error (hard rule 4). */
    it('toasts a 403 and does not sign the operator out', () => {
      const toast = TestBed.inject(ToastService);
      const session = TestBed.inject(SessionStore);
      const error = vi.spyOn(toast, 'error').mockImplementation(() => undefined);
      api.hide.mockReturnValue(
        throwError(() => ({ statusCode: 403, message: 'Forbidden.' }) as ApiError),
      );

      (
        actionQuery(
          'button[data-testid="hide-review"]',
          fixture.nativeElement as HTMLElement,
        ) as HTMLButtonElement
      ).click();

      expect(error).toHaveBeenCalledWith('Forbidden.');
      expect(session.admin()).not.toBeNull();
      expect(session.credential()?.token).toBe('token');
      expect(fixture.componentInstance.status()).toBe('ready');
    });

    /** A row that vanished mid-flight is "not found", never a sign-out. */
    it('renders the not-found state for a 404 from the hide', () => {
      const session = TestBed.inject(SessionStore);
      api.hide.mockReturnValue(
        throwError(() => ({ statusCode: 404, message: 'Not found.' }) as ApiError),
      );

      (
        actionQuery(
          'button[data-testid="hide-review"]',
          fixture.nativeElement as HTMLElement,
        ) as HTMLButtonElement
      ).click();

      expect(fixture.componentInstance.status()).toBe('not-found');
      expect(session.credential()?.token).toBe('token');
    });
  });

  describe('404 on load', () => {
    /**
     * `findGlobal()` returning null then `abort(404, …)`. 404 means "not
     * found" — it must never sign the operator out (hard rule 3).
     */
    it('renders the not-found state and keeps the session', async () => {
      const scoped = await create(
        throwError(() => ({ statusCode: 404, message: 'Not found.' }) as ApiError),
      );
      const session = TestBed.inject(SessionStore);

      expect(scoped.componentInstance.status()).toBe('not-found');
      expect(scoped.componentInstance.record()).toBeNull();
      expect(session.admin()).not.toBeNull();
      expect(session.credential()?.token).toBe('token');
      expect(
        (scoped.nativeElement as HTMLElement).querySelector('app-not-found-state'),
      ).not.toBeNull();
    });

    it('renders the not-found state for a non-numeric route id without calling the API', async () => {
      const scoped = await create(undefined, ALL_PERMISSIONS, 'abc');
      expect(scoped.componentInstance.status()).toBe('not-found');
      expect(api.show).not.toHaveBeenCalled();
    });
  });

  describe('broken images', () => {
    it('suppresses a failed URL and retries when the API returns a fresh one', async () => {
      const scoped = await create();
      const component = scoped.componentInstance;
      const image = component.images()[0]!;

      expect(component.imageUrl(image)).toBe('https://assets.example/reviews/501/a.jpg');
      component.onImageError(image.id, image.url!);
      expect(component.imageUrl(image)).toBeNull();
      const freshUrl = 'https://assets.example/reviews/501/a.jpg?fresh';
      expect(component.imageUrl({ ...image, url: freshUrl })).toBe(freshUrl);
      expect(component.imageUrl({ ...image, url: null, path: freshUrl })).toBe(freshUrl);
      expect(component.imageUrl({ ...image, url: null })).toBeNull();
    });

    it('offers a full image preview and keeps the unavailable-image caption', async () => {
      const scoped = await create(undefined, ALL_PERMISSIONS, undefined, { tab: 'images' });
      const host = scoped.nativeElement as HTMLElement;
      const previews = host.querySelectorAll<HTMLButtonElement>('button.review-detail__image-link');

      expect(previews).toHaveLength(1);
      expect(previews[0]?.getAttribute('aria-haspopup')).toBe('dialog');
      expect(previews[0]?.querySelector('img')?.getAttribute('src')).toBe(
        'https://assets.example/reviews/501/a.jpg',
      );
      expect(host.querySelector('.review-detail__image-fallback')).not.toBeNull();
      expect(host.querySelectorAll('.review-detail__image-caption')).toHaveLength(2);
    });

    it('prefers the signed image and tries the original before showing the fallback', async () => {
      const original = 'https://media.example/review.jpg?signature=test';
      const variant = 'https://media.example/thumb.webp?signature=test';
      const scoped = await create(
        {
          ...reviewRecord(),
          images: [
            {
              id: 9,
              path: 'reviews/501/a.jpg',
              url: original,
              variants: [{ url: variant, width: 320 }],
              sort_order: 1,
              created_at: null,
            },
          ],
        },
        ALL_PERMISSIONS,
        undefined,
        { tab: 'images' },
      );
      const host = scoped.nativeElement as HTMLElement;
      const preview = host.querySelector('button.review-detail__image-link')!;
      const thumbnail = preview.querySelector('img')!;

      expect(preview.getAttribute('aria-haspopup')).toBe('dialog');
      expect(thumbnail.getAttribute('src')).toBe(original);
      expect(thumbnail.getAttribute('srcset')).toBe(`${variant} 320w`);
      expect(thumbnail.getAttribute('sizes')).toBe('auto, 200px');

      thumbnail.dispatchEvent(new Event('error'));
      scoped.detectChanges();
      expect(thumbnail.getAttribute('srcset')).toBeNull();
      expect(thumbnail.getAttribute('src')).toBe(original);
      expect(host.querySelector('.review-detail__image-fallback')).toBeNull();

      thumbnail.dispatchEvent(new Event('error'));
      scoped.detectChanges();
      expect(host.querySelector('.review-detail__image-fallback')).not.toBeNull();
    });
  });
});

const ALL_PERMISSIONS: readonly PermissionKey[] = ['reviews.show', 'reviews.reject'];

function reviewRecord(): Review {
  return {
    id: 501,
    revision: 1,
    product_id: 77,
    user_id: 12,
    product_name: 'Running Shoe',
    user_name: 'Salma Ahmed',
    rating: 2,
    title: 'حذاء رديء',
    body: 'تمزق بعد أسبوع.',
    status: ReviewStatus.APPROVED,
    status_label: 'review::app.review-status.approved',
    is_verified_purchase: true,
    helpful_count: 3,
    images: [
      {
        id: 9,
        path: 'reviews/501/a.jpg',
        url: 'https://assets.example/reviews/501/a.jpg',
        sort_order: 1,
        created_at: null,
      },
      { id: 10, path: null, sort_order: 2, created_at: null },
    ],
    responses: [
      {
        id: 3,
        review_id: 501,
        replier_type: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
        replier_id: 8,
        body: 'نعتذر عن التجربة.',
        created_at: '2026-08-31T09:00:00+00:00',
        updated_at: '2026-08-31T09:00:00+00:00',
      },
    ],
    created_at: '2026-08-30T10:04:11+00:00',
    updated_at: '2026-08-30T10:04:11+00:00',
  };
}

function actionQuery(selector: string, root: HTMLElement): Element | null {
  const inline = root.querySelector(selector);
  if (inline) return inline;
  const trigger = root.querySelector<HTMLButtonElement>('.app-detail-header__overflow > button');
  if (trigger?.getAttribute('aria-expanded') === 'false') {
    trigger.click();
    TestBed.tick();
  }
  return (
    document
      .getElementById(trigger?.getAttribute('aria-controls') ?? '')
      ?.querySelector(selector) ?? null
  );
}
