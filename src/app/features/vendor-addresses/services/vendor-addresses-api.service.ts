import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { VendorAddress } from '@domain/models/vendor-address.model';
import { toListQueryParams } from '@shared/utils/list-query';
import { VendorAddressListQuery } from '../models/vendor-address-filters.model';
import { VendorAddressPayload } from '../models/vendor-address-payload.model';

export interface VendorAddressWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class VendorAddressesApiService extends CrudApiService<VendorAddress> {
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;

  constructor() {
    const api = inject(ApiClient);

    super(api, 'vendor-addresses');
  }

  override list(
    query: VendorAddressListQuery = {},
  ): Observable<Paginated<VendorAddress> | undefined> {
    return this.api.get<Paginated<VendorAddress>>(this.resourcePath, {
      params: toQueryParams(toListQueryParams(query as Readonly<Record<string, unknown>>)),
    });
  }

  /** JSON only — this resource has no file field. */
  override create(
    payload: VendorAddressPayload,
    options?: VendorAddressWriteOptions,
  ): Observable<VendorAddress | undefined>;
  override create(
    payload: Partial<VendorAddress> | FormData,
  ): Observable<VendorAddress | undefined>;
  override create(
    payload: VendorAddressPayload | Partial<VendorAddress> | FormData,
    options: VendorAddressWriteOptions = {},
  ): Observable<VendorAddress | undefined> {
    return this.api.post<VendorAddress>(this.resourcePath, payload, options);
  }

  /** `vendor_id` is `required` on update too, so it is re-sent every time. */
  override update(
    id: number,
    payload: VendorAddressPayload,
    options?: VendorAddressWriteOptions,
  ): Observable<VendorAddress | undefined>;
  override update(
    id: number,
    payload: Partial<VendorAddress>,
  ): Observable<VendorAddress | undefined>;
  override update(
    id: number,
    payload: VendorAddressPayload | Partial<VendorAddress>,
    options: VendorAddressWriteOptions = {},
  ): Observable<VendorAddress | undefined> {
    return this.api.put<VendorAddress>(`${this.resourcePath}/${id}`, payload, options);
  }
}
