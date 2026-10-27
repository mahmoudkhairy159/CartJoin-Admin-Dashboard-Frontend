import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { SeoEntityType } from '@domain/enums/seo-entity-type';
import { SeoRedirectType } from '@domain/enums/seo-redirect-type';
import { SeoMeta, SeoRedirect } from '@domain/models/seo.model';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import {
  SEO_ENTITY_TYPE_SLUGS,
  SEO_ENTITY_TYPE_VALUES,
  seoEntityTypeSlug,
  seoEntityTypeValue,
} from '../models/seo-entity-type.map';
import { SeoApiService } from './seo-api.service';
import {
  SEO_META_UNKNOWN_TOTAL,
  seoMetaHasMore,
  seoMetaTotalIsKnown,
} from './seo-meta-page.adapter';

describe('SeoApiService', () => {
  let service: SeoApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        // The real error interceptor, so the raw-body 404 assertion proves the
        // contract end to end rather than against a stub.
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(SeoApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  // --- Paths and verbs (Modules/Seo/routes/admin-api.php:17-21) --------------

  describe('paths and verbs', () => {
    it('lists redirects on GET /seo/redirects with the controller default per_page', () => {
      service.listRedirects().subscribe();
      const request = http.expectOne(apiUrl('/seo/redirects?page=1&per_page=15'));
      expect(request.request.method).toBe('GET');
      request.flush(redirectEnvelope([]));
    });

    it('shows a redirect on GET /seo/redirects/{id}', () => {
      service.showRedirect(17).subscribe();
      const request = http.expectOne(apiUrl('/seo/redirects/17'));
      expect(request.request.method).toBe('GET');
      request.flush({ success: true, statusCode: 200, data: redirectRow() });
    });

    it('lists meta on GET /seo/meta with the controller default per_page', () => {
      service.listMeta().subscribe();
      const request = http.expectOne(apiUrl('/seo/meta?page=1&per_page=15'));
      expect(request.request.method).toBe('GET');
      request.flush(metaBareEnvelope([]));
    });

    it('never attaches X-Tenant-ID — ?tenantId= is the only tenant narrowing', () => {
      service.listRedirects({ tenantId: 3 }).subscribe();
      const redirects = http.expectOne((c) => c.url === apiUrl('/seo/redirects'));
      expect(redirects.request.headers.has('X-Tenant-ID')).toBe(false);
      redirects.flush(redirectEnvelope([]));

      service.listMeta({ tenantId: 3 }).subscribe();
      const meta = http.expectOne((c) => c.url === apiUrl('/seo/meta'));
      expect(meta.request.headers.has('X-Tenant-ID')).toBe(false);
      meta.flush(metaBareEnvelope([]));
    });
  });

  // --- Redirect filters (SeoRedirectFilter.php) ------------------------------

  describe('the redirects list query', () => {
    it('sends exactly the keys SeoRedirectFilter implements', () => {
      service
        .listRedirects({
          page: 2,
          per_page: 25,
          search: '/old-shoes',
          tenantId: 3,
          type: SeoRedirectType.MOVED_PERMANENTLY,
          isActive: 0,
          dateRange: ['2026-08-01', '2026-08-31'],
        })
        .subscribe();

      const request = http.expectOne((c) => c.url === apiUrl('/seo/redirects'));
      const params = request.request.params;
      expect(params.get('page')).toBe('2');
      expect(params.get('per_page')).toBe('25');
      expect(params.get('search')).toBe('/old-shoes');
      expect(params.get('tenantId')).toBe('3');
      // The HTTP status code itself, not a 1-based ordinal.
      expect(params.get('type')).toBe('301');
      expect(params.get('isActive')).toBe('0');
      expect(params.get('dateRange[0]')).toBe('2026-08-01');
      expect(params.get('dateRange[1]')).toBe('2026-08-31');
      expect(params.has('dateRange')).toBe(false);

      request.flush(redirectEnvelope([]));
    });

    /**
     * `(bool) "false"` is `true` in PHP, so `isActive=false` would silently
     * mean "active only". The filter value must be the scalar `1`/`0`.
     */
    it('sends isActive as 1/0, never true/false', () => {
      service.listRedirects({ isActive: 1 }).subscribe();
      const request = http.expectOne((c) => c.url === apiUrl('/seo/redirects'));
      expect(request.request.params.get('isActive')).toBe('1');
      request.flush(redirectEnvelope([]));

      service.listRedirects({ isActive: 0 }).subscribe();
      const off = http.expectOne((c) => c.url === apiUrl('/seo/redirects'));
      expect(off.request.params.get('isActive')).toBe('0');
      off.flush(redirectEnvelope([]));
    });

    it('omits a malformed range instead of sending half of it', () => {
      service.listRedirects({ dateRange: undefined }).subscribe();
      const request = http.expectOne((c) => c.url === apiUrl('/seo/redirects'));
      expect(request.request.params.has('dateRange[0]')).toBe(false);
      expect(request.request.params.has('dateRange[1]')).toBe(false);
      request.flush(redirectEnvelope([]));
    });

    /** Both repositories paginate a fixed `latest()` builder. */
    it('never sends sortBy or sortDirection', () => {
      service.listRedirects({ sort: { field: 'hit_count', direction: 'desc' } }).subscribe();
      const request = http.expectOne((c) => c.url === apiUrl('/seo/redirects'));
      expect(request.request.params.has('sortBy')).toBe(false);
      expect(request.request.params.has('sortDirection')).toBe(false);
      request.flush(redirectEnvelope([]));
    });

    it('reads is_active as a real boolean, not a 0|1 tinyint', () => {
      let result: Paginated<SeoRedirect> | undefined;
      service.listRedirects().subscribe((value) => (result = value));
      http
        .expectOne((c) => c.url === apiUrl('/seo/redirects'))
        .flush(redirectEnvelope([redirectRow()]));

      expect(result?.items[0]?.is_active).toBe(true);
      expect(result?.items[0]?.type).toBe(301);
    });
  });

  // --- Meta filters and the entity_type round trip ---------------------------

  describe('the meta list query', () => {
    it('sends exactly the keys SeoMetaOverrideFilter implements', () => {
      service
        .listMeta({
          page: 3,
          per_page: 50,
          search: 'shoe',
          tenantId: 3,
          entityType: SeoEntityType.PRODUCT,
          entityId: 91,
          noindex: 1,
          dateRange: ['2026-08-01', '2026-08-31'],
        })
        .subscribe();

      const request = http.expectOne((c) => c.url === apiUrl('/seo/meta'));
      const params = request.request.params;
      expect(params.get('page')).toBe('3');
      expect(params.get('per_page')).toBe('50');
      expect(params.get('search')).toBe('shoe');
      expect(params.get('tenantId')).toBe('3');
      expect(params.get('entityId')).toBe('91');
      expect(params.get('noindex')).toBe('1');
      expect(params.get('dateRange[0]')).toBe('2026-08-01');
      expect(params.get('dateRange[1]')).toBe('2026-08-31');
      expect(params.has('sortBy')).toBe(false);
      expect(params.has('sortDirection')).toBe(false);

      request.flush(metaBareEnvelope([]));
    });

    /**
     * `SeoMetaOverrideFilter::entityType()` compares against the raw tinyint
     * column while `SeoMetaResource` emits the slug. Sending the slug returns
     * 200 with zero rows — never a 422 — so this is asserted explicitly.
     */
    it('sends entityType as the int, never the slug', () => {
      service.listMeta({ entityType: SeoEntityType.CATEGORY }).subscribe();
      const request = http.expectOne((c) => c.url === apiUrl('/seo/meta'));
      expect(request.request.params.get('entityType')).toBe('2');
      expect(request.request.params.get('entityType')).not.toBe('category');
      request.flush(metaBareEnvelope([]));
    });

    it('round-trips int → slug → int for every case, and rejects unknowns', () => {
      Object.entries(SEO_ENTITY_TYPE_SLUGS).forEach(([value, slug]) => {
        expect(seoEntityTypeSlug(Number(value))).toBe(slug);
        expect(seoEntityTypeValue(slug)).toBe(Number(value));
      });

      // The response's slug is what a row actually carries; it must resolve
      // back to the int the filter needs.
      expect(seoEntityTypeValue('product')).toBe(SEO_ENTITY_TYPE_VALUES.product);
      expect(seoEntityTypeSlug(SEO_ENTITY_TYPE_VALUES.brand)).toBe('brand');

      expect(seoEntityTypeSlug(0)).toBeUndefined();
      expect(seoEntityTypeSlug(99)).toBeUndefined();
      expect(seoEntityTypeSlug('product')).toBeUndefined();
      expect(seoEntityTypeValue('cms-page')).toBeUndefined();
      expect(seoEntityTypeValue(1)).toBeUndefined();
      expect(seoEntityTypeValue(null)).toBeUndefined();
    });

    it('reads noindex as a real boolean and entity_type as the slug', () => {
      let result: Paginated<SeoMeta> | undefined;
      service.listMeta().subscribe((value) => (result = value));
      http.expectOne((c) => c.url === apiUrl('/seo/meta')).flush(metaBareEnvelope([metaRow()]));

      expect(result?.items[0]?.noindex).toBe(false);
      expect(result?.items[0]?.entity_type).toBe('product');
    });
  });

  // --- The /seo/meta envelope bypass and its contract guard ------------------

  describe('the /seo/meta envelope', () => {
    /**
     * Today's shape: `data` is a bare array. The shared `ApiClient` normalizer
     * only synthesises a `Paginated` when it recognises a pagination block, so
     * it passes the array through and the feature's own adapter interprets it.
     */
    it('parses the bare item array through its own adapter, not the shared normalizer', () => {
      let result: Paginated<SeoMeta> | undefined;
      service.listMeta({ page: 1, per_page: 15 }).subscribe((value) => (result = value));

      const request = http.expectOne((c) => c.url === apiUrl('/seo/meta'));
      request.flush(metaBareEnvelope([metaRow()]));

      expect(result?.items.length).toBe(1);
      // Had it gone through `toPaginated()`, the bare array would have produced
      // an empty list with no error at all — the silent failure this guards.
      expect(result?.items[0]?.id).toBe(5);
      expect(result?.pagination.current_page).toBe(1);
      expect(result?.pagination.per_page).toBe(15);
    });

    it('reports no total, and offers no fabricated range', () => {
      let result: Paginated<SeoMeta> | undefined;
      service.listMeta().subscribe((value) => (result = value));
      http.expectOne((c) => c.url === apiUrl('/seo/meta')).flush(metaBareEnvelope([metaRow()]));

      expect(result!.pagination.total).toBe(SEO_META_UNKNOWN_TOTAL);
      expect(seoMetaTotalIsKnown(result!)).toBe(false);
      expect(result!.pagination.from).toBeNull();
      expect(result!.pagination.to).toBeNull();
    });

    it('infers "there may be more" from a full page only', () => {
      let full: Paginated<SeoMeta> | undefined;
      service.listMeta({ per_page: 2 }).subscribe((value) => (full = value));
      http
        .expectOne((c) => c.url === apiUrl('/seo/meta'))
        .flush(metaBareEnvelope([metaRow(), metaRow(6)]));
      expect(seoMetaHasMore(full!)).toBe(true);

      let partial: Paginated<SeoMeta> | undefined;
      service.listMeta({ per_page: 2 }).subscribe((value) => (partial = value));
      http.expectOne((c) => c.url === apiUrl('/seo/meta')).flush(metaBareEnvelope([metaRow()]));
      expect(seoMetaHasMore(partial!)).toBe(false);
    });

    /**
     * **Contract-shape guard.** The day `SeoController::metaIndex()` starts
     * returning a `SeoMetaCollection`, `ApiClient` normalizes the response and
     * this assertion starts passing — which is the signal that the bypass in
     * `seo-meta-page.adapter.ts` can be deleted and the numbered pager
     * restored. Paired with the assertion above for today's shape, so exactly
     * one of the two describes reality at any moment.
     */
    it('uses the real pagination as soon as the backend starts sending one', () => {
      let result: Paginated<SeoMeta> | undefined;
      service.listMeta().subscribe((value) => (result = value));

      http
        .expectOne((c) => c.url === apiUrl('/seo/meta'))
        .flush(metaPaginatedEnvelope([metaRow()]));

      expect(result!.pagination.total).toBe(42);
      expect(result!.pagination.last_page).toBe(3);
      expect(seoMetaTotalIsKnown(result!)).toBe(true);
      expect(result!.pagination.total).not.toBe(SEO_META_UNKNOWN_TOTAL);
    });
  });

  // --- The raw-body 404 on redirect show -------------------------------------

  /**
   * `abort(404, …)` with no `NotFoundHttpException` renderer registered in
   * `bootstrap/app.php:88-157` — the body has **no `success` and no
   * `statusCode`**. Classification must come from the HTTP status.
   */
  it('classifies the raw-body 404 from the HTTP status, not the envelope', () => {
    let error: ApiError | undefined;
    service.showRedirect(999).subscribe({
      next: () => undefined,
      error: (value: ApiError) => (error = value),
    });

    const body = { message: 'SEO resource not found.' };
    expect('statusCode' in body).toBe(false);
    expect('success' in body).toBe(false);

    http
      .expectOne(apiUrl('/seo/redirects/999'))
      .flush(body, { status: 404, statusText: 'Not Found' });

    expect(error?.statusCode).toBe(404);
    // And the raw body's `message` is still what reaches the operator.
    expect(error?.message).toBe('SEO resource not found.');
  });
});

// --- Fixtures ----------------------------------------------------------------

/** `SeoRedirectCollection.php:11-24` — the standard C1 envelope. */
function redirectEnvelope(items: readonly SeoRedirect[]) {
  return {
    success: true,
    statusCode: 200,
    message: 'Redirects retrieved.',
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

/** Today's `/seo/meta` body: a bare array under `data` (`SeoController.php:69-72`). */
function metaBareEnvelope(items: readonly SeoMeta[]) {
  return { success: true, statusCode: 200, message: 'SEO meta list retrieved.', data: items };
}

/** The shape a future `SeoMetaCollection` would produce. */
function metaPaginatedEnvelope(items: readonly SeoMeta[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: { total: 42, per_page: 15, current_page: 1, last_page: 3, from: 1, to: 15 },
    },
  };
}

function redirectRow(): SeoRedirect {
  return {
    id: 17,
    tenant_id: 3,
    from_path: '/old-shoes',
    to_path: '/shoes',
    type: SeoRedirectType.MOVED_PERMANENTLY,
    type_label: 'Moved Permanently (301)',
    // A real JSON boolean, cast in the resource — not a 0|1 tinyint.
    is_active: true,
    hit_count: 128,
    created_at: '2026-07-01T09:00:00.000000Z',
    updated_at: '2026-07-04T11:00:00.000000Z',
  };
}

function metaRow(id = 5): SeoMeta {
  return {
    id,
    tenant_id: 3,
    // The STRING slug, not the int the filter takes.
    entity_type: 'product',
    entity_type_label: 'Product',
    entity_id: 91,
    title: 'حذاء رياضي أزرق',
    description: 'وصف',
    canonical_url: 'https://shop.example.test/ar/shoes',
    noindex: false,
    created_at: '2026-07-01T09:00:00.000000Z',
    updated_at: '2026-07-04T11:00:00.000000Z',
  };
}
