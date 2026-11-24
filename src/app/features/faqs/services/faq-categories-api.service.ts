import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  FaqCategoryDetail,
  FaqCategoryListItem,
  FaqCategoryPayload,
} from '@domain/models/faq.model';
import {
  FaqCategoryDropdownQuery,
  FaqCategoryListQuery,
} from '../models/faq-category-filters.model';
import { FAQ_CATEGORY_DROPDOWN_PAGE_SIZE } from './faq-category-query.util';
import { faqCategoryListParams } from './faq-category-query.util';

export interface FaqCategoryWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class FaqCategoriesApiService extends CrudApiService<
  FaqCategoryDetail,
  number,
  FaqCategoryListItem
> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'faq-categories');
  }

  preview(id: number): Observable<FaqCategoryDetail | undefined> {
    return this.api.get<FaqCategoryDetail>(`${this.resourcePath}/${id}/preview`);
  }

  setActive(id: number, is_active: 0 | 1): Observable<void | undefined> {
    return this.api.patch<void>(`${this.resourcePath}/${id}/publication`, { is_active });
  }

  listRecords(
    query: FaqCategoryListQuery = {},
  ): Observable<Paginated<FaqCategoryListItem> | undefined> {
    return this.api.get<Paginated<FaqCategoryListItem>>(this.resourcePath, {
      params: toQueryParams(faqCategoryListParams(query)),
    });
  }

  createRecord(
    payload: FaqCategoryPayload,
    options: FaqCategoryWriteOptions = {},
  ): Observable<FaqCategoryDetail | undefined> {
    return this.api.post<FaqCategoryDetail>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: FaqCategoryPayload,
    options: FaqCategoryWriteOptions = {},
  ): Observable<FaqCategoryDetail | undefined> {
    return this.api.put<FaqCategoryDetail>(`${this.resourcePath}/${id}`, payload, options);
  }

  dropdown(
    query: FaqCategoryDropdownQuery = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page ?? FAQ_CATEGORY_DROPDOWN_PAGE_SIZE,
        tenantId: query.tenantId,
        isActive: query.isActive,
      }),
    });
  }

  override listDropdown(
    search?: string,
    perPage = FAQ_CATEGORY_DROPDOWN_PAGE_SIZE,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown({ search, per_page: perPage });
  }

  exportFile(query: FaqCategoryListQuery = {}): Observable<Blob> {
    const { page: _page, per_page: _perPage, ...rest } = query;
    return this.downloadSyncExport(faqCategoryListParams(rest));
  }
}
