import { toQueryParams } from '@core/api/query-params.util';
import {
  SettlementDetail,
  SettlementLine,
  SettlementLinesQuery,
} from '../models/settlement-detail.model';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Settlement } from '@domain/models/settlement.model';
import { SettlementListQuery } from '../models/settlement-filters.model';
import { settlementListParams } from './settlement-query.util';

/** Read-only admin settlement endpoints, all gated by settlements.show-all. */
@Injectable({ providedIn: 'root' })
export class SettlementsApiService extends CrudApiService<Settlement> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'settlements');
  }

  getSettlement(id: number): Observable<SettlementDetail | undefined> {
    return this.api.get<SettlementDetail>(`settlements/${id}`);
  }

  listSettlementLines(
    id: number,
    query: SettlementLinesQuery = {},
  ): Observable<Paginated<SettlementLine> | undefined> {
    return this.api.get<Paginated<SettlementLine>>(`settlements/${id}/lines`, {
      params: toQueryParams({
        page: query.page ?? 1,
        per_page: query.per_page ?? 15,
        lineType: query.lineType,
        search: query.search,
      }),
    });
  }

  listRecords(query: SettlementListQuery = {}): Observable<Paginated<Settlement> | undefined> {
    return this.list(settlementListParams(query));
  }
}
