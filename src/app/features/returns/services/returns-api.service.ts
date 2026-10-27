import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { ReturnRequest } from '@domain/models/return.model';
import { ReturnListQuery } from '../models/return-filters.model';
import { returnListParams } from './return-query.util';

/**
 * `Modules/OrderReturn/routes/admin-api.php` — exactly two routes, both GET,
 * both behind `permission:returns.show`:
 *
 * ```php
 * Route::get('returns',           'index');
 * Route::get('returns/{return}',  'show') ->whereNumber('return');
 * ```
 *
 * Cross-tenant, read-only oversight. Approve/reject/receive/restock/refund
 * live on the tenant guard, so the inherited `CrudApiService` mutators must
 * never be called from this feature — only `show()` and `listRecords()`
 * correspond to a real endpoint.
 */
@Injectable({ providedIn: 'root' })
export class ReturnsApiService extends CrudApiService<ReturnRequest, number, ReturnRequest> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'returns');
  }

  listRecords(query: ReturnListQuery = {}): Observable<Paginated<ReturnRequest> | undefined> {
    return this.list(returnListParams(query));
  }
}
