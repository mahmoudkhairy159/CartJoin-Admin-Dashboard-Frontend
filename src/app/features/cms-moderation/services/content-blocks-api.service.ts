import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { ContentBlock } from '@domain/models/cms.model';
import { ContentBlockListQuery } from '../models/cms-filters.model';
import { contentBlockListParams } from './cms-query.util';

/**
 * `Modules/Cms/routes/admin-api.php:31-35` — `cms/content-blocks` index, show
 * and moderate. Same three-route shape as pages and menus, different path and
 * different payload, hence a third service rather than a shared one.
 *
 * No create/update/delete/toggle/export member is reachable on this guard.
 */
@Injectable({ providedIn: 'root' })
export class ContentBlocksApiService extends CrudApiService<ContentBlock> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'cms/content-blocks');
  }

  listRecords(query: ContentBlockListQuery = {}): Observable<Paginated<ContentBlock> | undefined> {
    return this.list(contentBlockListParams(query));
  }

  moderate(id: number, reason?: string): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/moderate`, reason ? { reason } : {});
  }

  release(id: number, reason: string): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/release`, { reason });
  }
}
