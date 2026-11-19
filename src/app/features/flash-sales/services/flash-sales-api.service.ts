import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { FlashSale, FlashSaleUpdatePayload } from '@domain/models/flash-sale.model';
import { FlashSaleListQuery } from '../models/flash-sale-filters.model';
import { flashSaleListParams } from './flash-sale-query.util';

/**
 * `Modules/FlashSale/routes/admin-api.php` — moderation surface: index, show
 * and update only. No create, no destroy, no toggle: products and lifecycle
 * are managed on the tenant surface.
 */
@Injectable({ providedIn: 'root' })
export class FlashSalesApiService extends CrudApiService<FlashSale, number, FlashSale> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'flash-sales');
  }

  listRecords(query: FlashSaleListQuery = {}): Observable<Paginated<FlashSale> | undefined> {
    return this.list(flashSaleListParams(query));
  }

  moderate(id: number, action: 'end' | 'cancel', reason: string): Observable<unknown> {
    return this.api.post(`${this.resourcePath}/${id}/moderate`, { action, reason });
  }

  updateRecord(
    id: number,
    payload: FlashSaleUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<FlashSale | undefined> {
    const requestBody = toRequestBody(payload);
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<FlashSale>(`${this.resourcePath}/${id}`, requestBody, options);
  }
}
