import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Settlement } from '@domain/models/settlement.model';
import { SettlementListQuery } from '../models/settlement-filters.model';
import { settlementListParams } from './settlement-query.util';

/**
 * `Modules/SettlementPayout/routes/admin-api.php` — one settlement route:
 *
 * ```php
 * Route::get('settlements', [AdminSettlementController::class, 'index']);
 * ```
 *
 * behind `permission:settlements.show-all`. There is **no** show, create,
 * update, destroy, approve, dispute or export route on the admin guard, so
 * every inherited `CrudApiService` mutator — and `show()`, and both export
 * families — corresponds to nothing and must never be called from this
 * feature. `listRecords()` is the entire surface.
 *
 * `SettlementCollection` wraps the page as `{data, meta{current_page,
 * last_page, per_page, total}}`; `ApiClient` normalizes the `meta` envelope
 * alongside `pagination` and `items`, so no per-service pager shim is needed.
 */
@Injectable({ providedIn: 'root' })
export class SettlementsApiService extends CrudApiService<Settlement> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'settlements');
  }

  listRecords(query: SettlementListQuery = {}): Observable<Paginated<Settlement> | undefined> {
    return this.list(settlementListParams(query));
  }
}
