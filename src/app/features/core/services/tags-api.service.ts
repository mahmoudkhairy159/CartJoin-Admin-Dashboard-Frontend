import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Tag, TagDropdownQuery, TagListQuery, TagPayload } from '../models/tag.models';
import { tagDropdownParams, tagListParams } from './core-query.util';

@Injectable({ providedIn: 'root' })
export class TagsApiService extends CrudApiService<Tag, number, Tag> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'tags');
  }

  listRecords(query: TagListQuery = {}): Observable<Paginated<Tag> | undefined> {
    return this.api.get<Paginated<Tag>>(this.resourcePath, {
      params: toQueryParams(tagListParams(query)),
    });
  }

  createRecord(payload: TagPayload): Observable<Tag | undefined> {
    return this.api.post<Tag>(this.resourcePath, payload);
  }

  updateRecord(id: number, payload: TagPayload): Observable<Tag | undefined> {
    const { name, is_active } = payload;
    return this.api.put<Tag>(`${this.resourcePath}/${id}`, { name, is_active });
  }

  dropdown(query: TagDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams(tagDropdownParams(query)),
    });
  }

  override listDropdown(
    search?: string,
    perPage = 100,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown({ search, per_page: perPage });
  }
}
