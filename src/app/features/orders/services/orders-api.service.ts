import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Order } from '@domain/models/order.model';
import { OrderListQuery } from '../models/order-filters.model';
import { orderListParams } from './order-query.util';

/**
 * `Modules/Order/routes/admin-api.php` — exactly two routes, both GET, both
 * behind `permission:orders.show`:
 *
 * ```php
 * Route::get('orders',      [OrderController::class, 'index']);
 * Route::get('orders/{id}', [OrderController::class, 'show']);
 * ```
 *
 * Cross-tenant, read-only oversight. There is **no** create, update, destroy,
 * `toggle-is-active`, `list-dropdown`, export or import route, so the inherited
 * `CrudApiService` mutators must never be called from this feature — only
 * `show()` and `listRecords()` correspond to a real endpoint.
 */
@Injectable({ providedIn: 'root' })
export class OrdersApiService extends CrudApiService<Order, number, Order> {
  constructor(api: ApiClient) {
    super(api, 'orders');
  }

  listRecords(query: OrderListQuery = {}): Observable<Paginated<Order> | undefined> {
    return this.list(orderListParams(query));
  }
}
