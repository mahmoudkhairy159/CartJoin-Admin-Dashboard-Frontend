import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  VendorPayoutAccount,
  VendorPayoutAccountListItem,
} from '@domain/models/vendor-payout-account.model';
import { toListQueryParams } from '@shared/utils/list-query';
import { VendorPayoutAccountListQuery } from '../models/vendor-payout-account-filters.model';
import {
  VendorPayoutAccountCreatePayload,
  VendorPayoutAccountUpdatePayload,
  VendorPayoutAccountVerificationPayload,
} from '../models/vendor-payout-account-payload.model';

export interface VendorPayoutAccountWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class VendorPayoutAccountsApiService extends CrudApiService<
  VendorPayoutAccount,
  number,
  VendorPayoutAccountListItem
> {
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;

  constructor() {
    const api = inject(ApiClient);

    super(api, 'vendor-payout-accounts');
  }

  override list(
    query: VendorPayoutAccountListQuery = {},
  ): Observable<Paginated<VendorPayoutAccountListItem> | undefined> {
    return this.api.get<Paginated<VendorPayoutAccountListItem>>(this.resourcePath, {
      params: toQueryParams(toListQueryParams(query as Readonly<Record<string, unknown>>)),
    });
  }

  /**
   * A duplicate `(vendor_id, tenant_id)` pair comes back as a plain `422` from
   * `DuplicatePayoutAccountException`, with the message in `message` and no
   * `errors` map — so callers surface it as the form summary, not a field error.
   */
  override create(
    payload: VendorPayoutAccountCreatePayload,
    options?: VendorPayoutAccountWriteOptions,
  ): Observable<VendorPayoutAccount | undefined>;
  override create(
    payload: Partial<VendorPayoutAccount> | FormData,
  ): Observable<VendorPayoutAccount | undefined>;
  override create(
    payload: VendorPayoutAccountCreatePayload | Partial<VendorPayoutAccount> | FormData,
    options: VendorPayoutAccountWriteOptions = {},
  ): Observable<VendorPayoutAccount | undefined> {
    return this.api.post<VendorPayoutAccount>(this.resourcePath, payload, options);
  }

  override update(
    id: number,
    payload: VendorPayoutAccountUpdatePayload,
    options?: VendorPayoutAccountWriteOptions,
  ): Observable<VendorPayoutAccount | undefined>;
  override update(
    id: number,
    payload: Partial<VendorPayoutAccount>,
  ): Observable<VendorPayoutAccount | undefined>;
  override update(
    id: number,
    payload: VendorPayoutAccountUpdatePayload | Partial<VendorPayoutAccount>,
    options: VendorPayoutAccountWriteOptions = {},
  ): Observable<VendorPayoutAccount | undefined> {
    return this.api.put<VendorPayoutAccount>(`${this.resourcePath}/${id}`, payload, options);
  }

  verify(
    id: number,
    payload: VendorPayoutAccountVerificationPayload,
    options: VendorPayoutAccountWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/verify`, payload, options);
  }

  unverify(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/unverify`);
  }
}
