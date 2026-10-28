import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { ShippingProvider, ShippingProviderPayload } from '@domain/models/shipping-provider.model';
import { ShippingProviderListQuery } from '../models/shipping-provider-filters.model';
import { shippingProviderListParams } from './shipping-provider-query.util';

export interface ShippingProviderWriteOptions {
  context?: HttpContext;
}

/**
 * `Modules/ShippingProvider/routes/admin-api.php` — the full five-route CRUD
 * set (`GET`/`POST` on `/shipping-providers`, `GET`/`PUT`/`DELETE` on
 * `/shipping-providers/{id}`), all behind `permission:shipping-providers.*`.
 *
 * `store`/`update` are **message-only** responses (`BaseController::
 * handleStore`/`handleUpdate` return `messageResponse(...)`, never the model),
 * so `createRecord`/`updateRecord` resolve to `undefined` on success — callers
 * must navigate/refetch rather than expect the written record back.
 */
@Injectable({ providedIn: 'root' })
export class ShippingProvidersApiService extends CrudApiService<ShippingProvider> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'shipping-providers');
  }

  listRecords(
    query: ShippingProviderListQuery = {},
  ): Observable<Paginated<ShippingProvider> | undefined> {
    return this.list(shippingProviderListParams(query));
  }

  createRecord(
    payload: ShippingProviderPayload,
    options: ShippingProviderWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: ShippingProviderPayload,
    options: ShippingProviderWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.put<void>(`${this.resourcePath}/${id}`, payload, options);
  }
}
