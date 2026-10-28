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

  /**
   * `POST cms/content-blocks/{id}/moderate` — force-deactivates the block so it
   * stops rendering on the storefront. No body, no query params
   * (`ContentBlockController.php:90`).
   *
   * Identical read-then-toggle shape to navigation menus: the service does
   * `is_active ? 0 : 1` (`ContentBlockService.php:95`) and only the controller's
   * `if ($block->is_active)` (`ContentBlockController.php:95-97`) keeps
   * `/moderate` from re-activating an inactive block. Re-fetch after every
   * call; never optimistically flip.
   *
   * Response is message-only (`ContentBlockController.php:99-103`) — `undefined`
   * is success.
   */
  moderate(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/moderate`, {});
  }
}
