import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { FlashSale, FlashSalePayload } from '@domain/models/flash-sale.model';
import { FlashSaleListQuery, flashSaleListParams } from '../models/flash-sale-filters.model';

export interface FlashSaleWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class FlashSalesApiService extends CrudApiService<FlashSale, number, FlashSale> {
  constructor(api: ApiClient) {
    super(api, 'flash-sales');
  }

  listRecords(query: FlashSaleListQuery = {}): Observable<Paginated<FlashSale> | undefined> {
    return this.api.get<Paginated<FlashSale>>(this.resourcePath, {
      params: toQueryParams(flashSaleListParams(query)),
    });
  }

  updateRecord(id: number, payload: FlashSalePayload, options: FlashSaleWriteOptions = {}): Observable<FlashSale | undefined> {
    return this.api.put<FlashSale>(`${this.resourcePath}/${id}`, payload, options);
  }
}
