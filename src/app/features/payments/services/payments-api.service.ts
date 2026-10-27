import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Payment } from '@domain/models/payment.model';
import { PaymentListQuery } from '../models/payment-filters.model';
import { paymentListParams } from './payment-query.util';

/**
 * `Modules/Payment/routes/admin-api.php` — exactly two routes, both GET, both
 * behind `permission:payments.transactions.show`:
 *
 * ```php
 * Route::get('/',            'index')->prefix('payments');
 * Route::get('/{payment}',   'show') ->whereNumber('payment');
 * ```
 *
 * Cross-tenant, read-only oversight. There is **no** create, update, destroy,
 * approve/reject (tenant surface), proof download or export route on the admin
 * guard, so the inherited `CrudApiService` mutators must never be called from
 * this feature — only `show()` and `listRecords()` correspond to a real
 * endpoint.
 */
@Injectable({ providedIn: 'root' })
export class PaymentsApiService extends CrudApiService<Payment, number, Payment> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'payments');
  }

  listRecords(query: PaymentListQuery = {}): Observable<Paginated<Payment> | undefined> {
    return this.list(paymentListParams(query));
  }
}
