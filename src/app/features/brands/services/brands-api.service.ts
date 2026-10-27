import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Brand,
  BrandCreatePayload,
  BrandDropdownOption,
  BrandUpdatePayload,
} from '@domain/models/brand.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { BrandDropdownQuery, BrandListQuery } from '../models/brand-filters.model';
import { brandListParams } from './brand-query.util';

/**
 * `Modules/Brand/routes/admin-api.php` — the only Phase 8 resource on its
 * bare path (`/brands`, no module prefix; contrast `/category/categories`).
 *
 * `dateRange` is whitelisted by `indexFilters()` but not exposed, matching the
 * categories/taxes decision: the shared URL-query pipeline carries scalar
 * filters and no shared date-pair control exists yet.
 */
@Injectable({ providedIn: 'root' })
export class BrandsApiService extends CrudApiService<Brand, number, Brand> {
  constructor() {
    const api = inject(ApiClient);

    // PATCH for `toggle-is-active` (route file line 18 — Tenants/Vendors use PUT).
    super(api, 'brands', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: BrandListQuery = {}): Observable<Paginated<Brand> | undefined> {
    return this.list(brandListParams(query));
  }

  /**
   * `GET /brands/list-dropdown` — **not** filtered to active rows
   * (`listDropdown()` calls the generic `getAll()` with no `active()` scope),
   * so pass `isActive: 1` explicitly when a picker should hide disabled brands.
   */
  dropdown(query: BrandDropdownQuery = {}): Observable<Paginated<BrandDropdownOption> | undefined> {
    return this.api.get<Paginated<BrandDropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({
        search: query.search,
        per_page: query.per_page,
        tenantId: query.tenantId,
        isActive: query.isActive,
      }),
    });
  }

  /** Convenience source for `entity-select`, typed as its shared option shape. */
  dropdownSource(
    query: BrandDropdownQuery = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.dropdown(query);
  }

  createRecord(
    payload: BrandCreatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Brand | undefined> {
    return this.api.post<Brand>(this.resourcePath, toRequestBody(payload), options);
  }

  updateRecord(
    id: number,
    payload: BrandUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Brand | undefined> {
    const requestBody = toRequestBody(payload);
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<Brand>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** Synchronous export (C4 pattern B): `GET /export` streams the `.xlsx`. */
  exportFile(query: BrandListQuery = {}): Observable<Blob> {
    const { page: _page, per_page: _perPage, ...rest } = query;
    return this.downloadSyncExport(brandListParams(rest));
  }
}
