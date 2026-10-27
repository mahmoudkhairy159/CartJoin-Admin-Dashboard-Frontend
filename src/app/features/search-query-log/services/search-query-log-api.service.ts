import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { SearchQueryLogListQuery } from '../models/search-query-log-filters.model';
import { searchQueryLogListParams } from './search-query-log-query.util';

/**
 * `Modules/Search/routes/admin-api.php` — **one** route, the entire admin
 * surface of the Search module:
 *
 * ```php
 * Route::get('search/query-log', [SearchController::class, 'queryLog']);
 * ```
 *
 * There is no show route, no export, no aggregate endpoint and no top-terms
 * endpoint, so every other member inherited from `CrudApiService` is
 * unreachable and must never be called — `listRecords()` is the whole API.
 *
 * The resource path is the nested `search/query-log` rather than a top-level
 * resource name, which is why this service passes the full segment pair to
 * `super()` instead of following the usual one-word convention.
 */
@Injectable({ providedIn: 'root' })
export class SearchQueryLogApiService extends CrudApiService<SearchQueryLog> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'search/query-log');
  }

  listRecords(
    query: SearchQueryLogListQuery = {},
  ): Observable<Paginated<SearchQueryLog> | undefined> {
    return this.list(searchQueryLogListParams(query));
  }
}
