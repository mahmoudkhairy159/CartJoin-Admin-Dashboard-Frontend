import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { PriceList } from '@domain/models/price-list.model';
import { PriceListListQuery } from '../models/price-list-filters.model';
import { priceListListParams } from './price-list-query.util';

/**
 * `Modules/PriceList/routes/admin-api.php` — exactly two routes, both GET,
 * both behind `permission:price_lists.show`:
 *
 * ```php
 * Route::prefix('/price-lists')->group(function () {
 *     Route::get('/',     'index');
 *     Route::get('/{id}', 'show');
 * });
 * ```
 *
 * Cross-tenant, read-only oversight. Create, update, delete and the item
 * `sync` all live on the tenant guard, so the inherited `CrudApiService`
 * mutators (`create`, `update`, `destroy`, `toggleActive`), the export/import
 * helpers and `listDropdown()` **must never be called** from this feature —
 * there is no `/price-lists/export` and no `/price-lists/list-dropdown` route.
 * Only `listRecords()` and `show()` map to a real endpoint.
 *
 * `PriceListCollection` uses the standard C1 envelope (`data.data[]` +
 * `data.pagination{…}`), not `meta` and not `items` — verified against
 * `App/resources/Tenant/PriceList/PriceListCollection.php`, which the admin
 * controller reuses.
 */
@Injectable({ providedIn: 'root' })
export class PriceListsApiService extends CrudApiService<PriceList, number, PriceList> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'price-lists');
  }

  listRecords(query: PriceListListQuery = {}): Observable<Paginated<PriceList> | undefined> {
    return this.list(priceListListParams(query));
  }
}
