/**
 * The single vendor-administrators API owner. Feature 004 introduced the
 * literal-first `listByVendor()` slice for its owners editor; feature 005
 * extends that same service with CRUD and lifecycle operations (OPEN-13).
 */
import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { VendorAdmin, VendorAdminListItem } from '@domain/models/vendor-admin.model';
import { VendorAdminListQuery } from '../models/vendor-admin-filters.model';
import {
  VendorAdminCreatePayload,
  VendorAdminUpdatePayload,
} from '../models/vendor-admin-payload.model';

export interface VendorAdminWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class VendorAdminsApiService extends CrudApiService<
  VendorAdmin,
  number,
  VendorAdminListItem
> {
  /** Platform staff export uses the queued job interface. */
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    const api = inject(ApiClient);

    super(api, 'vendor-admins');
  }

  override startExport(
    query: VendorAdminListQuery = {},
  ): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toVendorAdminQueryRecord(query));
  }

  override list(
    query: VendorAdminListQuery = {},
  ): Observable<Paginated<VendorAdminListItem> | undefined> {
    return this.api.get<Paginated<VendorAdminListItem>>(this.resourcePath, {
      params: toQueryParams(toVendorAdminQueryRecord(query)),
    });
  }

  /** Literal segment before the identifier — `vendor-admins/vendor/{vendorId}`. */
  listByVendor(
    vendorId: number,
    query: VendorAdminListQuery = {},
  ): Observable<Paginated<VendorAdminListItem> | undefined> {
    return this.api.get<Paginated<VendorAdminListItem>>(`${this.resourcePath}/vendor/${vendorId}`, {
      params: toQueryParams(toVendorAdminQueryRecord(query, true)),
    });
  }

  override create(
    payload: VendorAdminCreatePayload,
    options?: VendorAdminWriteOptions,
  ): Observable<VendorAdmin | undefined>;
  override create(payload: Partial<VendorAdmin> | FormData): Observable<VendorAdmin | undefined>;
  override create(
    payload: VendorAdminCreatePayload | Partial<VendorAdmin> | FormData,
    options: VendorAdminWriteOptions = {},
  ): Observable<VendorAdmin | undefined> {
    if (isFormData(payload)) {
      return this.api.post<VendorAdmin>(this.resourcePath, payload, options);
    }
    return this.api.post<VendorAdmin>(this.resourcePath, toRequestBody(payload), options);
  }

  override update(
    id: number,
    payload: VendorAdminUpdatePayload,
    options?: VendorAdminWriteOptions,
  ): Observable<VendorAdmin | undefined>;
  override update(id: number, payload: Partial<VendorAdmin>): Observable<VendorAdmin | undefined>;
  override update(
    id: number,
    payload: VendorAdminUpdatePayload | Partial<VendorAdmin>,
    options: VendorAdminWriteOptions = {},
  ): Observable<VendorAdmin | undefined> {
    const requestBody = toRequestBody(withoutBlankPassword(payload));
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<VendorAdmin>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** `PUT /vendor-admins/{id}/toggle-is-active` is a flip; callers refetch after success. */
  override toggleActive(id: number): Observable<void | undefined> {
    return this.api.put<void>(`${this.resourcePath}/${id}/toggle-is-active`);
  }

  /** Platform middleware gates restore on vendor-admins.update (C-008). */
  restoreAccount(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/restore-account`);
  }
}

function toVendorAdminQueryRecord(
  query: VendorAdminListQuery,
  omitVendorId = false,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    ...(omitVendorId ? {} : { vendorId: query.vendorId }),
    roleId: query.roleId,
    isActive: query.isActive,
    isOwner: query.isOwner,
  };
}

function withoutBlankPassword<TPayload extends object>(payload: TPayload): TPayload {
  const { password, password_confirmation, ...rest } = payload as TPayload & {
    password?: string | null;
    password_confirmation?: string | null;
  };
  const changesPassword = !!password?.trim() || !!password_confirmation?.trim();
  return (
    changesPassword
      ? { ...rest, password: password ?? '', password_confirmation: password_confirmation ?? '' }
      : rest
  ) as TPayload;
}
