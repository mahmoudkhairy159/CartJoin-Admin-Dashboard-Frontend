import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Product, ProductCreatePayload, ProductUpdatePayload } from '@domain/models/product.model';
import { ProductListQuery } from '../models/product-filters.model';
import { productListParams } from './product-query.util';

/**
 * `Modules/Product/routes/admin-api.php` — five endpoints only, on the
 * module-prefixed path `product/products` (a `products` path 404s on every
 * call). No toggle, no export, no import, no dropdown, no publish action on
 * this guard: those live on the tenant/vendor surfaces.
 *
 * Update is PUT-only (JSON) — there is no `POST` + `_method=PUT` spoof route
 * here, and the multipart `image` field is deliberately not shipped
 * (products.md Constraint 3).
 */
@Injectable({ providedIn: 'root' })
export class ProductsApiService extends CrudApiService<Product, number, Product> {
  constructor(api: ApiClient) {
    super(api, 'product/products');
  }

  listRecords(query: ProductListQuery = {}): Observable<Paginated<Product> | undefined> {
    return this.list(productListParams(query));
  }

  createRecord(
    payload: ProductCreatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Product | undefined> {
    return this.api.post<Product>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: ProductUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Product | undefined> {
    return this.api.put<Product>(`${this.resourcePath}/${id}`, payload, options);
  }
}
