import { Injectable, isDevMode, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { SeoMeta, SeoRedirect } from '@domain/models/seo.model';
import { SEO_PAGE_SIZE, SeoMetaListQuery, SeoRedirectListQuery } from '../models/seo-filters.model';
import { adaptSeoMetaPage } from './seo-meta-page.adapter';
import { seoMetaListParams, seoRedirectListParams } from './seo-query.util';

/**
 * `Modules/Seo/routes/admin-api.php:17-21` — the entire admin surface of the
 * Seo module, three `Route::get` declarations and nothing else:
 *
 * ```php
 * Route::get('seo/redirects',            [SeoController::class, 'redirectIndex']);
 * Route::get('seo/redirects/{redirect}', [SeoController::class, 'redirectShow']);
 * Route::get('seo/meta',                 [SeoController::class, 'metaIndex']);
 * ```
 *
 * There is no `POST`/`PUT`/`PATCH`/`DELETE` of any kind, no
 * `GET /seo/meta/{id}`, no `/seo/settings`, no sitemap or robots endpoint, no
 * `/export`, no `/list-dropdown` and no `/toggle-is-active`. Every inherited
 * `CrudApiService` member other than `list()` and `show()` is therefore
 * unreachable and must never be called — the write surface lives on
 * `tenant-api`, a separate application.
 *
 * The base path is `seo/redirects` because that is the only resource with two
 * verbs; `/seo/meta` is a sibling path rather than a sub-resource, so it is
 * requested directly instead of being bent into the CRUD path convention.
 */
@Injectable({ providedIn: 'root' })
export class SeoApiService extends CrudApiService<SeoRedirect> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'seo/redirects');
  }

  /** `GET /seo/redirects` — standard C1 envelope via `SeoRedirectCollection`. */
  listRedirects(query: SeoRedirectListQuery = {}): Observable<Paginated<SeoRedirect> | undefined> {
    return this.list(seoRedirectListParams(query));
  }

  /**
   * `GET /seo/redirects/{redirect}`.
   *
   * A miss `abort(404, …)`s (`SeoController.php:52-54`) rather than calling
   * `errorResponse()`, and `bootstrap/app.php:88-157` registers no
   * `NotFoundHttpException` renderer — so the failure body is Laravel's raw
   * `{"message": "SEO resource not found."}` with **no `success` and no
   * `statusCode`**.
   *
   * Nothing extra is needed here: `mapHttpError()` already classifies on
   * `error.status` first (`core/interceptors/error.interceptor.ts:93`,
   * `statusCode: error.status || readNumber(body['statusCode']) || 0`) and
   * already prefers `body['message']` (`:87-88`). Verified rather than
   * assumed, and asserted in the spec, because an interceptor that read
   * `body.statusCode` instead would classify this 404 as a `0`.
   */
  showRedirect(id: number): Observable<SeoRedirect | undefined> {
    return this.show(id);
  }

  /**
   * `GET /seo/meta` — **non-standard envelope**, read through its own adapter.
   *
   * The response is a bare item array with no pagination metadata; see
   * `seo-meta-page.adapter.ts` for why, and why the bypass is here rather than
   * in `ApiClient`. The request is typed `unknown` precisely so the adapter,
   * not the shared normalizer, decides what the body means.
   */
  listMeta(query: SeoMetaListQuery = {}): Observable<Paginated<SeoMeta> | undefined> {
    const params = seoMetaListParams(query);
    const requested = {
      page: Number(params['page'] ?? 1),
      per_page: Number(params['per_page'] ?? SEO_PAGE_SIZE),
    };

    return this.api.get<unknown>('seo/meta', { params: toQueryParams(params) }).pipe(
      map((raw) => {
        const adaptation = adaptSeoMetaPage(raw, requested);

        // The signal that the backend added the missing `SeoMetaCollection`.
        // Loud in development, silent in production: the adapter keeps working
        // either way, so this is a cleanup prompt, not a failure.
        if (adaptation.envelopeFixed && isDevMode()) {
          console.warn(
            '[seo] GET /seo/meta now returns a pagination object — the ' +
              'SeoMetaCollection fix has landed. Delete seo-meta-page.adapter.ts ' +
              'and restore the numbered pager on the meta list.',
          );
        }

        return adaptation.page;
      }),
    );
  }
}
