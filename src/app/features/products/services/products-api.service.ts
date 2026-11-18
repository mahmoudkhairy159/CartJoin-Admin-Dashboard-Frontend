import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { toQueryParams } from '@core/api/query-params.util';
import {
  ProductReviewCommand,
  ProductReviewDecision,
  ProductReviewEvent,
  ProductReviewState,
} from '../models/product-review.model';

import { ApiClient } from '@core/api/api-client.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Product, ProductCreatePayload, ProductUpdatePayload } from '@domain/models/product.model';
import { ProductListQuery } from '../models/product-filters.model';
import { productListParams } from './product-query.util';

/**
 * `Modules/Product/routes/admin-api.php` — CRUD and guarded publication review, on the
 * module-prefixed path `product/products` (a `products` path 404s on every
 * call). No toggle, export, import or dropdown on this guard.
 *
 * Update is PUT-only (JSON) — there is no `POST` + `_method=PUT` spoof route
 * here, and the multipart `image` field is deliberately not shipped
 * (products.md Constraint 3).
 */
@Injectable({ providedIn: 'root' })
export class ProductsApiService extends CrudApiService<Product, number, Product> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'product/products');
  }

  listRecords(query: ProductListQuery = {}): Observable<Paginated<Product> | undefined> {
    return this.list(productListParams(query));
  }

  reviewState(id: number): Observable<ProductReviewState | undefined> {
    return this.api.get<ProductReviewState>(`${this.resourcePath}/${id}/review`);
  }

  reviewEvents(
    id: number,
    before: number,
  ): Observable<{ items: ProductReviewEvent[]; next_before_id: number | null } | undefined> {
    return this.api.get<{ items: ProductReviewEvent[]; next_before_id: number | null }>(
      `${this.resourcePath}/${id}/review/events`,
      { params: toQueryParams({ before_id: before }) },
    );
  }

  reviewCommand(
    id: number,
    decision: ProductReviewDecision,
    command: ProductReviewCommand,
  ): Observable<ProductReviewState | undefined> {
    return this.api.post<ProductReviewState>(`${this.resourcePath}/${id}/${decision}`, command);
  }

  unpublish(id: number): Observable<ProductReviewState | undefined> {
    return this.api.post<ProductReviewState>(`${this.resourcePath}/${id}/unpublish`);
  }

  createRecord(
    payload: ProductCreatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Product | undefined> {
    // An `image`/`images[]` payload switches the whole write to multipart.
    return this.api.post<Product>(this.resourcePath, toRequestBody(payload), options);
  }

  updateRecord(
    id: number,
    payload: ProductUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Product | undefined> {
    // Files make the body multipart; PHP leaves $_FILES empty on a real PUT,
    // so the multipart branch spoofs the verb with POST + _method=PUT.
    const body = toRequestBody(payload);
    return isFormData(body)
      ? this.updateMultipart(id, body, options)
      : this.api.put<Product>(`${this.resourcePath}/${id}`, body, options);
  }
}
