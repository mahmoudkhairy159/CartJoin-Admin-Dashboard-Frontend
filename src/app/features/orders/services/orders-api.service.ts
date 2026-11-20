import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Order, OrderListItem } from '@domain/models/order.model';
import { OrderListQuery } from '../models/order-filters.model';
import { orderListParams } from './order-query.util';

/** What the order picker narrows its option feed by. */
export interface OrderDropdownQuery {
  search?: string;
  per_page?: number;
  tenantId?: number;
  vendorId?: number;
  currencyId?: number;
}

/**
 * Order lines are a **different resource root** (`order-items`), not a
 * sub-path of `orders`, so {@link OrdersApiService.orderItemDropdown} addresses
 * it by absolute path rather than through `resourcePath`.
 */
const ORDER_ITEMS_DROPDOWN_PATH = 'order-items/list-dropdown';

/** Explicit, because the platform's own default is ten rows. */
const DROPDOWN_PAGE_SIZE = 100;

/**
 * `Modules/Order/routes/admin-api.php` — four routes, all GET, all behind
 * `permission:orders.show`:
 *
 * ```php
 * Route::get('orders',                     [OrderController::class,     'index']);
 * Route::get('orders/list-dropdown',       [OrderController::class,     'listDropdown']); // before {id}
 * Route::get('orders/{id}',                [OrderController::class,     'show'])->whereNumber('id');
 * Route::get('order-items/list-dropdown',  [OrderItemController::class, 'listDropdown']);
 * ```
 *
 * Cross-tenant, read-only oversight. There is still **no** create, update,
 * destroy, `toggle-is-active`, export or import route, so the inherited
 * `CrudApiService` mutators must never be called from this feature — only
 * `show()`, `listRecords()` and the two dropdown feeds correspond to a real
 * endpoint.
 */
@Injectable({ providedIn: 'root' })
export class OrdersApiService extends CrudApiService<Order, number, OrderListItem> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'orders');
  }

  listRecords(query: OrderListQuery = {}): Observable<Paginated<OrderListItem> | undefined> {
    return this.list(orderListParams(query));
  }

  confirmation(id: number): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/${id}/confirmation`);
  }

  /**
   * `GET /orders/list-dropdown` — `{id, name}` options labelled
   * `{order_number} — {grand_total} {currency_code}`.
   *
   * Scoped by tenant (and optionally vendor) wherever a scope exists: an
   * unscoped feed over every order on the platform cannot resolve a seeded id
   * to a label within the pages `app-entity-select` is willing to fetch, and
   * the picker would render a bare `#1201`.
   *
   * The dropdown resource returns `{id, name}` only — deliberately none of the
   * buyer fields `OrderResource` embeds. The server may still *match* on them
   * (`OrderFilter::search()` covers the buyer's name, email and phone), which
   * is how operators find an order; matching is not returning.
   */
  orderDropdown(query: OrderDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page ?? DROPDOWN_PAGE_SIZE,
        tenantId: query.tenantId,
        vendorId: query.vendorId,
        currencyId: query.currencyId,
      }),
    });
  }

  /**
   * `GET /order-items/list-dropdown?orderId=…` — one order's lines, labelled
   * `{product_name} · {variant_name} · SKU {sku} · ×{quantity}` with the line's
   * snapshot thumbnail as `image_url`.
   *
   * `orderId` is **required by the server** (422 otherwise): there is no
   * cross-order line list, by design. Callers must therefore not call this
   * until an order is chosen — the adjustment form's source returns
   * `of(undefined)` instead, so the 422 is never reached.
   */
  orderItemDropdown(query: {
    orderId: number;
    search?: string;
    per_page?: number;
  }): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(ORDER_ITEMS_DROPDOWN_PATH, {
      params: toQueryParams({
        orderId: query.orderId,
        search: query.search,
        per_page: query.per_page ?? DROPDOWN_PAGE_SIZE,
      }),
    });
  }
}
