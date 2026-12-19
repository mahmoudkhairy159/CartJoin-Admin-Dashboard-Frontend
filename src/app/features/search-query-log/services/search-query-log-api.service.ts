import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { SearchQueryLogListQuery } from '../models/search-query-log-filters.model';
import { searchQueryLogListParams } from './search-query-log-query.util';

export interface SearchAnalytics {
  from: string;
  to: string;
  searches: number;
  zero_results: number;
  zero_result_rate: number | null;
  measured_searches: number;
  clicked_searches: number;
  no_click_searches: number;
  top_terms: { query: string; searches: number; zero_results: number }[];
}

@Injectable({ providedIn: 'root' })
export class SearchQueryLogApiService extends CrudApiService<SearchQueryLog> {
  private readonly analyticsClient = inject(ApiClient);

  constructor() {
    const api = inject(ApiClient);

    super(api, 'search/query-log');
  }

  exportAnalytics(
    params: Record<string, string | number>,
  ): Observable<{ job_id: string } | undefined> {
    return this.analyticsClient.post<{ job_id: string }>('search/analytics/export', params);
  }

  analytics(params: Record<string, string | number>): Observable<SearchAnalytics | undefined> {
    return this.analyticsClient.get<SearchAnalytics>('search/analytics', { params });
  }

  listRecords(
    query: SearchQueryLogListQuery = {},
  ): Observable<Paginated<SearchQueryLog> | undefined> {
    return this.list(searchQueryLogListParams(query));
  }
}
