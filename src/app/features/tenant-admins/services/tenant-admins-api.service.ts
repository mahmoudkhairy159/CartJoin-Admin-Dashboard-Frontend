/**
 * The single tenant-administrators API owner. Feature 004 introduced the
 * literal-first `listByTenant()` slice for its owners editor; feature 005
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
import { TenantAdmin, TenantAdminListItem } from '@domain/models/tenant-admin.model';
import { TenantAdminListQuery } from '../models/tenant-admin-filters.model';
import {
  TenantAdminCreatePayload,
  TenantAdminUpdatePayload,
} from '../models/tenant-admin-payload.model';

export interface TenantAdminWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class TenantAdminsApiService extends CrudApiService<
  TenantAdmin,
  number,
  TenantAdminListItem
> {
  /** D-004: dispatch-only backend bulk routes are deliberately unreachable. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    const api = inject(ApiClient);

    super(api, 'tenant-admins');
  }

  override list(
    query: TenantAdminListQuery = {},
  ): Observable<Paginated<TenantAdminListItem> | undefined> {
    return this.api.get<Paginated<TenantAdminListItem>>(this.resourcePath, {
      params: toQueryParams(toTenantAdminQueryRecord(query)),
    });
  }

  /** Literal segment before the identifier — `tenant-admins/tenant/{tenantId}`. */
  listByTenant(
    tenantId: number,
    query: TenantAdminListQuery = {},
  ): Observable<Paginated<TenantAdminListItem> | undefined> {
    return this.api.get<Paginated<TenantAdminListItem>>(`${this.resourcePath}/tenant/${tenantId}`, {
      params: toQueryParams(toTenantAdminQueryRecord(query, true)),
    });
  }

  override create(
    payload: TenantAdminCreatePayload,
    options?: TenantAdminWriteOptions,
  ): Observable<TenantAdmin | undefined>;
  override create(payload: Partial<TenantAdmin> | FormData): Observable<TenantAdmin | undefined>;
  override create(
    payload: TenantAdminCreatePayload | Partial<TenantAdmin> | FormData,
    options: TenantAdminWriteOptions = {},
  ): Observable<TenantAdmin | undefined> {
    if (isFormData(payload)) {
      return this.api.post<TenantAdmin>(this.resourcePath, payload, options);
    }
    return this.api.post<TenantAdmin>(this.resourcePath, toRequestBody(payload), options);
  }

  override update(
    id: number,
    payload: TenantAdminUpdatePayload,
    options?: TenantAdminWriteOptions,
  ): Observable<TenantAdmin | undefined>;
  override update(id: number, payload: Partial<TenantAdmin>): Observable<TenantAdmin | undefined>;
  override update(
    id: number,
    payload: TenantAdminUpdatePayload | Partial<TenantAdmin>,
    options: TenantAdminWriteOptions = {},
  ): Observable<TenantAdmin | undefined> {
    const requestBody = toRequestBody(withoutBlankPassword(payload));
    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }
    return this.api.put<TenantAdmin>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** Platform middleware gates deactivate on tenant-admins.destroy (C-008). */
  deactivate(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/deactivate`);
  }

  /** Platform middleware gates restore on tenant-admins.update (C-008). */
  restoreAccount(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/restore-account`);
  }
}

function toTenantAdminQueryRecord(
  query: TenantAdminListQuery,
  omitTenantId = false,
): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    ...(omitTenantId ? {} : { tenantId: query.tenantId }),
    roleId: query.roleId,
    isActive: query.isActive,
    blocked: query.blocked,
    deletedByUser: query.deletedByUser,
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function allowedSort(sort: TenantAdminListQuery['sort']): TenantAdminListQuery['sort'] | undefined {
  return sort && ['id', 'created_at', 'updated_at'].includes(sort.field) ? sort : undefined;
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
