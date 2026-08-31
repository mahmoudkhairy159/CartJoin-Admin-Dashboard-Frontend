import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Banner, BannerPayload } from '@domain/models/banner.model';
import { BannerListQuery, bannerListParams } from '../models/banner-filters.model';

export interface BannerWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class BannersApiService extends CrudApiService<Banner, number, Banner> {
  constructor(api: ApiClient) {
    super(api, 'banners', { toggleActiveVerb: 'PATCH' });
  }

  listRecords(query: BannerListQuery = {}): Observable<Paginated<Banner> | undefined> {
    return this.api.get<Paginated<Banner>>(this.resourcePath, {
      params: toQueryParams(bannerListParams(query)),
    });
  }

  createRecord(payload: BannerPayload, options: BannerWriteOptions = {}): Observable<Banner | undefined> {
    return this.api.post<Banner>(this.resourcePath, payload, options);
  }

  updateRecord(id: number, payload: BannerPayload, options: BannerWriteOptions = {}): Observable<Banner | undefined> {
    const { tenant_id: _tenantId, ...updatePayload } = payload;
    return this.api.put<Banner>(`${this.resourcePath}/${id}`, updatePayload, options);
  }
}
