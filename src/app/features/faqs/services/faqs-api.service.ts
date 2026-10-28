import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { FaqDetail, FaqListItem, FaqPayload } from '@domain/models/faq.model';
import { FaqListQuery } from '../models/faq-filters.model';
import { faqListParams } from './faq-query.util';

export interface FaqWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class FaqsApiService extends CrudApiService<FaqDetail, number, FaqListItem> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'faqs');
  }

  listRecords(query: FaqListQuery = {}): Observable<Paginated<FaqListItem> | undefined> {
    return this.api.get<Paginated<FaqListItem>>(this.resourcePath, {
      params: toQueryParams(faqListParams(query)),
    });
  }

  createRecord(
    payload: FaqPayload,
    options: FaqWriteOptions = {},
  ): Observable<FaqDetail | undefined> {
    return this.api.post<FaqDetail>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: FaqPayload,
    options: FaqWriteOptions = {},
  ): Observable<FaqDetail | undefined> {
    return this.api.put<FaqDetail>(`${this.resourcePath}/${id}`, payload, options);
  }

  reorder(ids: readonly number[]): Observable<void | undefined> {
    return this.api.put<void>(`${this.resourcePath}/reorder`, { ids });
  }

  exportFile(query: FaqListQuery = {}): Observable<Blob> {
    const { page: _page, per_page: _perPage, ...rest } = query;
    return this.downloadSyncExport(faqListParams(rest));
  }
}
