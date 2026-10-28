import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Refund } from '@domain/models/refund.model';
import { RefundListQuery } from '../models/refund-filters.model';
import { refundListParams } from './refund-query.util';

/**
 * `Modules/Refund/routes/admin-api.php` — exactly two routes, both GET, both
 * behind `permission:refunds.show`:
 *
 * ```php
 * Route::get('refunds',           'index');
 * Route::get('refunds/{refund}',  'show') ->whereNumber('refund');
 * ```
 *
 * Cross-tenant, read-only oversight. Create/preview/settle/withdraw live on
 * the tenant guard (`SettleRefundRequest` etc.), so the inherited
 * `CrudApiService` mutators must never be called from this feature — only
 * `show()` and `listRecords()` correspond to a real endpoint.
 */
@Injectable({ providedIn: 'root' })
export class RefundsApiService extends CrudApiService<Refund, number, Refund> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'refunds');
  }

  listRecords(query: RefundListQuery = {}): Observable<Paginated<Refund> | undefined> {
    return this.list(refundListParams(query));
  }
}
