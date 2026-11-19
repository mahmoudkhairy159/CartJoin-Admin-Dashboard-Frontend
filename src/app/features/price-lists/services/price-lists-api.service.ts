import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { PriceList, PriceListItem } from '@domain/models/price-list.model';
import { PriceListListQuery } from '../models/price-list-filters.model';
import { priceListListParams } from './price-list-query.util';

/** Read-only platform oversight under `price_lists.show`. Writes use the tenant API. */
@Injectable({ providedIn: 'root' })
export class PriceListsApiService extends CrudApiService<PriceList, number, PriceList> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'price-lists');
  }

  listRecords(query: PriceListListQuery = {}): Observable<Paginated<PriceList> | undefined> {
    return this.list(priceListListParams(query));
  }

  showSummary(id: number): Observable<PriceList | undefined> {
    return this.api.get<PriceList>(`${this.resourcePath}/${id}`, {
      params: { include_items: 0 },
    });
  }

  listItems(
    id: number,
    page: number,
    perPage: number,
  ): Observable<Paginated<PriceListItem> | undefined> {
    return this.api.get<Paginated<PriceListItem>>(`${this.resourcePath}/${id}/items`, {
      params: { page, per_page: perPage },
    });
  }
}
