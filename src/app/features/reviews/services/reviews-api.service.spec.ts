import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ReviewsApiService } from './reviews-api.service';

describe('ReviewsApiService', () => {
  let service: ReviewsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        // The real error interceptor, so the 404 assertion proves the contract
        // end to end (ApiError.statusCode, no sign-out).
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(ReviewsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('the three routes', () => {
    it('lists on GET /reviews with the controller default per_page', () => {
      service.listRecords().subscribe();
      const request = http.expectOne(apiUrl('/reviews?page=1&per_page=15'));
      expect(request.request.method).toBe('GET');
      request.flush(pageEnvelope([]));
    });

    it('shows on GET /reviews/{review}', () => {
      let result: Review | undefined;
      service.show(42).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(apiUrl('/reviews/42'));
      expect(request.request.method).toBe('GET');
      request.flush(resourceEnvelope(reviewRow()));

      expect(result?.id).toBe(501);
    });

    /**
     * `Admin\ReviewController::destroy()` returns
     * `successResponse(new ReviewResource($hidden), …)` — 200 **with a body**,
     * not 204. The service must parse that body rather than assume no content.
     */
    it('hides on DELETE /reviews/{review} and parses the returned resource', () => {
      let result: Review | undefined;
      service.hide(501, { expected_revision: 1, reason: 'Policy violation' }).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(apiUrl('/reviews/501'));
      expect(request.request.method).toBe('DELETE');
      expect(request.request.body).toEqual({ expected_revision: 1, reason: 'Policy violation' });

      request.flush(resourceEnvelope({ ...reviewRow(), status: ReviewStatus.HIDDEN }), {
        status: 200,
        statusText: 'OK',
      });

      expect(result).toBeDefined();
      expect(result?.status).toBe(ReviewStatus.HIDDEN);
      // `HIDDEN (4)` is not `REJECTED (3)` — the two outcomes must stay apart.
      expect(result?.status).not.toBe(ReviewStatus.REJECTED);
    });

    it('surfaces a 404 from the hide as a 404 ApiError, not a session error', () => {
      let error: ApiError | undefined;
      service.hide(999, { expected_revision: 1, reason: 'Policy violation' }).subscribe({
        next: () => undefined,
        error: (value: ApiError) => {
          error = value;
        },
      });

      http
        .expectOne(apiUrl('/reviews/999'))
        .flush(
          { success: false, statusCode: 404, message: 'Not found.' },
          { status: 404, statusText: 'Not Found' },
        );

      expect(error?.statusCode).toBe(404);
    });

    it('surfaces a 404 from the show as a 404 ApiError', () => {
      let error: ApiError | undefined;
      service.show(999).subscribe({
        next: () => undefined,
        error: (value: ApiError) => {
          error = value;
        },
      });

      http
        .expectOne(apiUrl('/reviews/999'))
        .flush(
          { success: false, statusCode: 404, message: 'Not found.' },
          { status: 404, statusText: 'Not Found' },
        );

      expect(error?.statusCode).toBe(404);
    });
  });

  describe('list params', () => {
    it('sends every supported filter, dateRange as a two-element array', () => {
      service
        .listRecords({
          page: 2,
          per_page: 25,
          search: 'fake',
          status: ReviewStatus.HIDDEN,
          tenantId: 4,
          productId: 77,
          userId: 12,
          rating: 1,
          isVerifiedPurchase: 1,
          dateRange: ['2026-08-01', '2026-08-31'],
        })
        .subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reviews'));
      const params = request.request.params;

      expect(request.request.method).toBe('GET');
      expect(params.get('page')).toBe('2');
      expect(params.get('per_page')).toBe('25');
      expect(params.get('search')).toBe('fake');
      expect(params.get('status')).toBe('4');
      expect(params.get('tenantId')).toBe('4');
      expect(params.get('productId')).toBe('77');
      expect(params.get('userId')).toBe('12');
      expect(params.get('rating')).toBe('1');
      expect(params.get('isVerifiedPurchase')).toBe('1');
      // `ReviewFilter::dateRange()` requires `count($dates) === 2`, so a
      // comma-joined scalar would be dropped server-side.
      expect(params.get('dateRange[0]')).toBe('2026-08-01');
      expect(params.get('dateRange[1]')).toBe('2026-08-31');
      expect(params.has('dateRange')).toBe(false);

      request.flush(pageEnvelope([reviewRow()]));
    });

    /**
     * `isVerifiedPurchase` casts with `(bool)` server-side and PHP reads the
     * query string `"0"` as false, so "unverified only" must actually be sent
     * as `0` rather than being dropped as falsy.
     */
    it('sends isVerifiedPurchase=0 rather than omitting it', () => {
      service.listRecords({ isVerifiedPurchase: 0 }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reviews'));
      expect(request.request.params.get('isVerifiedPurchase')).toBe('0');
      request.flush(pageEnvelope([]));
    });

    /**
     * `Admin\ReviewController::index` forwards `$request->query()` wholesale,
     * so an unsupported key would be silently ignored and quietly return the
     * unfiltered cross-tenant stream. Nothing outside `ReviewFilter` is sent.
     */
    it('never sends a key ReviewFilter does not implement', () => {
      service
        .listRecords({
          tenantId: 4,
          // Deliberately smuggled through the untyped edge of the query object.
          ...({ vendorId: 9, orderId: 3, isActive: 1, reason: 'spam' } as object),
        })
        .subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reviews'));
      const params = request.request.params;
      ['vendorId', 'orderId', 'isActive', 'reason'].forEach((key) => {
        expect(params.has(key)).toBe(false);
      });

      // The complete legal key set, and nothing beyond it.
      expect(params.keys().sort()).toEqual(['page', 'per_page', 'tenantId']);
      request.flush(pageEnvelope([]));
    });

    /** `ReviewRepository::listGlobal()` pins `->latest()`; nothing reads sort. */
    it('never sends sortBy or sortDirection', () => {
      service.listRecords({ sort: { field: 'rating', direction: 'desc' } }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reviews'));
      expect(request.request.params.has('sortBy')).toBe(false);
      expect(request.request.params.has('sortDirection')).toBe(false);
      request.flush(pageEnvelope([]));
    });

    it('omits a malformed range instead of sending half of it', () => {
      service.listRecords({ dateRange: undefined }).subscribe();
      const request = http.expectOne((candidate) => candidate.url === apiUrl('/reviews'));
      expect(request.request.params.has('dateRange[0]')).toBe(false);
      expect(request.request.params.has('dateRange[1]')).toBe(false);
      request.flush(pageEnvelope([]));
    });
  });

  describe('tenant scoping', () => {
    it('never attaches X-Tenant-ID on review routes', () => {
      service.listRecords({ tenantId: 4 }).subscribe();
      const list = http.expectOne((candidate) => candidate.url === apiUrl('/reviews'));
      expect(list.request.headers.has('X-Tenant-ID')).toBe(false);
      list.flush(pageEnvelope([]));

      service.show(501).subscribe();
      const show = http.expectOne(apiUrl('/reviews/501'));
      expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
      show.flush(resourceEnvelope(reviewRow()));

      service.hide(501, { expected_revision: 1, reason: 'Policy violation' }).subscribe();
      const hide = http.expectOne(apiUrl('/reviews/501'));
      expect(hide.request.headers.has('X-Tenant-ID')).toBe(false);
      hide.flush(resourceEnvelope(reviewRow()));
    });
  });
});

function pageEnvelope(items: readonly Review[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 15,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

function resourceEnvelope(review: Review) {
  return { success: true, statusCode: 200, data: review };
}

function reviewRow(): Review {
  return {
    id: 501,
    revision: 1,
    product_id: 77,
    user_id: 12,
    rating: 1,
    title: 'منتج سيئ',
    body: 'لم يعمل إطلاقًا.',
    status: ReviewStatus.APPROVED,
    status_label: 'review::app.review-status.approved',
    is_verified_purchase: true,
    helpful_count: 3,
    created_at: '2026-08-30T10:04:11+00:00',
    updated_at: '2026-08-30T10:04:11+00:00',
  };
}
