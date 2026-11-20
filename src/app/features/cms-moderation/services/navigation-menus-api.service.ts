import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { NavigationMenu } from '@domain/models/cms.model';
import { NavigationMenuListQuery } from '../models/cms-filters.model';
import { navigationMenuListParams } from './cms-query.util';

/**
 * `Modules/Cms/routes/admin-api.php:38-42` — `cms/navigation-menus` index,
 * show and moderate. A separate service from pages and blocks because the path
 * and the payload shape differ; the three share nothing but the moderate verb.
 *
 * **`show` is not just `index` for one row here.**
 * `NavigationMenuController::show()` is hand-written rather than delegated to
 * `handleShow` specifically so it can run `resolveItemTargets($menu)` before
 * serialising (`NavigationMenuController.php:79-95`). That is the only place
 * `items[].link_target` is populated for page/category links — `index()`
 * delegates to `handleIndex` and never runs it
 * (`NavigationMenuController.php:74-77`), so on a list response `link_target`
 * falls back to the raw `url` for external items and is `null` for everything
 * else (`NavigationMenuItemResource.php:46-55`). Never render a resolved
 * destination column on the list.
 *
 * No create/update/delete/reorder/export member is reachable on this guard.
 */
@Injectable({ providedIn: 'root' })
export class NavigationMenusApiService extends CrudApiService<NavigationMenu> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'cms/navigation-menus');
  }

  listRecords(
    query: NavigationMenuListQuery = {},
  ): Observable<Paginated<NavigationMenu> | undefined> {
    return this.list(navigationMenuListParams(query));
  }

  moderate(id: number, reason?: string): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/moderate`, reason ? { reason } : {});
  }

  release(id: number, reason: string): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/release`, { reason });
  }
}
