import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { CmsPage } from '@domain/models/cms.model';
import { CmsPageListQuery } from '../models/cms-filters.model';
import { cmsPageListParams } from './cms-query.util';

/**
 * `Modules/Cms/routes/admin-api.php:24-28` — three routes under the **`cms`
 * module prefix** (`:21`):
 *
 * ```php
 * Route::get('/',              'index');    // GET  cms/pages
 * Route::get('/{id}',          'show');     // GET  cms/pages/{id}
 * Route::post('/{id}/moderate','moderate'); // POST cms/pages/{id}/moderate
 * ```
 *
 * The prefix is the same trap flagged for `/category/categories` and
 * `/product/products` (CLAUDE.md hard rule 13): the resource is `pages`, but the
 * path is `cms/pages`.
 *
 * Everything else inherited from `CrudApiService` — `create`, `update`,
 * `destroy`, `toggleActive`, `listDropdown`, every export and import member — is
 * **unreachable on this guard** and must never be called. There are no such
 * routes and no such ACL keys.
 */
@Injectable({ providedIn: 'root' })
export class CmsPagesApiService extends CrudApiService<CmsPage> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'cms/pages');
  }

  listRecords(query: CmsPageListQuery = {}): Observable<Paginated<CmsPage> | undefined> {
    return this.list(cmsPageListParams(query));
  }

  moderate(id: number, reason?: string): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/moderate`, reason ? { reason } : {});
  }

  release(id: number, reason: string): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/release`, { reason });
  }
}
