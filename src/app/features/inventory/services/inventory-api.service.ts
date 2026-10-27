import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { InventoryBalance } from '@domain/models/inventory-balance.model';
import { InventoryBalanceListQuery } from '../models/inventory-balance-filters.model';
import { inventoryBalanceListParams } from './inventory-query.util';

/**
 * `Modules/Inventory/routes/admin-api.php` — exactly one route:
 *
 * ```php
 * Route::get('inventory/balances', [InventoryBalanceController::class, 'index']);
 * ```
 *
 * Behind `permission:inventory.balances.show`, applied in the controller
 * constructor rather than route middleware. Cross-tenant, read-only. There is
 * no show/create/update/destroy/export endpoint, so only `listRecords()`
 * corresponds to a real endpoint — the inherited `CrudApiService` mutators,
 * `show()`, and export/import helpers must never be called from this
 * feature.
 */
@Injectable({ providedIn: 'root' })
export class InventoryApiService extends CrudApiService<InventoryBalance> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'inventory/balances');
  }

  listRecords(
    query: InventoryBalanceListQuery = {},
  ): Observable<Paginated<InventoryBalance> | undefined> {
    return this.list(inventoryBalanceListParams(query));
  }
}
