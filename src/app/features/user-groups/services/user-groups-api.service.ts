import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { UserGroup } from '@domain/models/user-group.model';
import { UserGroupListQuery } from '../models/user-group-filters.model';
import { userGroupListParams } from './user-group-query.util';

/**
 * `Modules/PriceList/routes/admin-api.php` — exactly two routes, both GET,
 * both behind `permission:user_groups.show`:
 *
 * ```php
 * Route::prefix('/user-groups')->group(function () {
 *     Route::get('/',     'index');
 *     Route::get('/{id}', 'show');
 * });
 * ```
 *
 * Cross-tenant, read-only oversight. Every write — create, update, delete,
 * add/remove members — lives on the tenant guard, so the inherited
 * `CrudApiService` mutators (`create`, `update`, `destroy`, `toggleActive`,
 * the export/import helpers, `listDropdown`) **must never be called** from this
 * feature: only `listRecords()` and `show()` map to a real endpoint.
 *
 * `UserGroupCollection` uses the standard C1 envelope
 * (`data.data[]` + `data.pagination{…}`), not `meta` and not `items` — verified
 * against `App/resources/Admin/UserGroup/UserGroupCollection.php`.
 */
@Injectable({ providedIn: 'root' })
export class UserGroupsApiService extends CrudApiService<UserGroup, number, UserGroup> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'user-groups');
  }

  listRecords(query: UserGroupListQuery = {}): Observable<Paginated<UserGroup> | undefined> {
    return this.list(userGroupListParams(query));
  }

  /**
   * Picker source for the price-list `userGroupId` filter.
   *
   * There is **no `GET /user-groups/list-dropdown`** on this surface (no
   * dropdown route exists anywhere in the module), so the inherited
   * `listDropdown()` would 404. This projects the real index endpoint instead:
   * the same request, the same `user_groups.show` permission, the same
   * server-side `search` — only the row shape is narrowed to what
   * `entity-select` consumes. Nothing is invented and nothing is filtered
   * client-side.
   */
  listOptions(query: {
    search?: string;
    per_page: number;
  }): Observable<Paginated<DropdownOption> | undefined> {
    return this.listRecords({ page: 1, per_page: query.per_page, search: query.search }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((group) => ({ id: group.id, name: group.name })),
            }
          : page,
      ),
    );
  }
}
