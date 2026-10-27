import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Coupon,
  CouponCreatePayload,
  CouponRedemption,
  CouponUpdatePayload,
} from '@domain/models/coupon.model';
import { CouponListQuery } from '../models/coupon-filters.model';
import { CouponRedemptionListQuery } from '../models/coupon-redemption-filters.model';
import {
  couponExportParams,
  couponListParams,
  couponRedemptionListParams,
} from './coupon-query.util';

/**
 * `Modules/Coupon/routes/admin-api.php` — CRUD + `GET /export` (synchronous,
 * throttled 10/min) + `GET /{id}/redemptions`, all on the bare `/coupons`
 * path. No toggle, no dropdown, no import, no async export job.
 *
 * Update is a PUT with sparse semantics: the payload mapper decides field by
 * field what travels; message-only envelopes count as success.
 */
@Injectable({ providedIn: 'root' })
export class CouponsApiService extends CrudApiService<Coupon, number, Coupon> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'coupons');
  }

  listRecords(query: CouponListQuery = {}): Observable<Paginated<Coupon> | undefined> {
    return this.list(couponListParams(query));
  }

  createRecord(
    payload: CouponCreatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Coupon | undefined> {
    return this.api.post<Coupon>(this.resourcePath, payload, options);
  }

  updateRecord(
    id: number,
    payload: CouponUpdatePayload,
    options: { context?: import('@angular/common/http').HttpContext } = {},
  ): Observable<Coupon | undefined> {
    return this.api.put<Coupon>(`${this.resourcePath}/${id}`, payload, options);
  }

  /** `GET /coupons/{id}/redemptions` — newest-first, not sortable. */
  listRedemptions(
    id: number,
    query: CouponRedemptionListQuery = {},
  ): Observable<Paginated<CouponRedemption> | undefined> {
    return this.api.get<Paginated<CouponRedemption>>(`${this.resourcePath}/${id}/redemptions`, {
      params: toQueryParams(couponRedemptionListParams(query)),
    });
  }

  /**
   * Synchronous export (C4): one GET with the CURRENT list filters minus
   * paging — exactly the eight keys `exportFilters()` whitelists, so the
   * exported set matches the screen.
   */
  exportFile(query: CouponListQuery = {}): Observable<Blob> {
    return this.downloadSyncExport(couponExportParams(query));
  }
}
