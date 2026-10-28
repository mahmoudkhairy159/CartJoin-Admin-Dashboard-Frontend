import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Color, ColorDropdownQuery, ColorListQuery, ColorPayload } from '../models/color.models';
import { colorDropdownParams, colorListParams } from './core-query.util';

@Injectable({ providedIn: 'root' })
export class ColorsApiService extends CrudApiService<Color, number, Color> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'colors');
  }

  listRecords(query: ColorListQuery = {}): Observable<Paginated<Color> | undefined> {
    return this.api.get<Paginated<Color>>(this.resourcePath, {
      params: toQueryParams(colorListParams(query)),
    });
  }

  createRecord(payload: ColorPayload): Observable<Color | undefined> {
    return this.api.post<Color>(this.resourcePath, payload);
  }

  updateRecord(id: number, payload: ColorPayload): Observable<Color | undefined> {
    return this.api.put<Color>(`${this.resourcePath}/${id}`, payload);
  }

  dropdown(query: ColorDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams(colorDropdownParams(query)),
    });
  }

  override listDropdown(
    search?: string,
    perPage = 100,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown({ title: search, per_page: perPage });
  }
}
