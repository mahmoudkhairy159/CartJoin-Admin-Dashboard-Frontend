import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { TenantVendor, TenantVendorListItem } from '@domain/models/tenant-vendor.model';
import { normalizeOptionalText } from '@shared/utils/text';
import { TenantVendorListQuery } from '../models/tenant-vendor-filters.model';
import {
  TenantVendorCommissionPayload,
  TenantVendorCreatePayload,
  TenantVendorTransitionPayload,
} from '../models/tenant-vendor-payload.model';

export interface TenantVendorWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class TenantVendorsApiService extends CrudApiService<
  TenantVendor,
  number,
  TenantVendorListItem
> {
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly update = undefined as never;
  override readonly destroy = undefined as never;

  constructor() {
    const api = inject(ApiClient);

    super(api, 'tenant-vendors');
  }

  override list(
    query: TenantVendorListQuery = {},
  ): Observable<Paginated<TenantVendorListItem> | undefined> {
    return this.api.get<Paginated<TenantVendorListItem>>(this.resourcePath, {
      params: toQueryParams(toTenantVendorQueryRecord(query)),
    });
  }

  override create(
    payload: TenantVendorCreatePayload,
    options: TenantVendorWriteOptions = {},
  ): Observable<TenantVendor | undefined> {
    return this.api.post<TenantVendor>(this.resourcePath, toCreatePayload(payload), options);
  }

  approve(id: number, payload: TenantVendorTransitionPayload = {}): Observable<void | undefined> {
    return this.transition(id, 'approve', payload);
  }

  suspend(id: number, payload: TenantVendorTransitionPayload = {}): Observable<void | undefined> {
    return this.transition(id, 'suspend', payload);
  }

  reject(id: number, payload: TenantVendorTransitionPayload = {}): Observable<void | undefined> {
    return this.transition(id, 'reject', payload);
  }

  markPending(
    id: number,
    payload: TenantVendorTransitionPayload = {},
  ): Observable<void | undefined> {
    return this.transition(id, 'pending', payload);
  }

  updateCommission(
    id: number,
    payload: TenantVendorCommissionPayload,
    options: TenantVendorWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/commission`, payload, options);
  }

  private transition(
    id: number,
    action: 'approve' | 'suspend' | 'reject' | 'pending',
    payload: TenantVendorTransitionPayload,
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/${action}`, {
      notes: normalizeOptionalText(payload.notes),
    });
  }
}

function toTenantVendorQueryRecord(query: TenantVendorListQuery): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    status: query.status,
    tenantId: query.tenantId,
    vendorId: query.vendorId,
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function allowedSort(
  sort: TenantVendorListQuery['sort'],
): TenantVendorListQuery['sort'] | undefined {
  return sort && ['id', 'created_at', 'updated_at'].includes(sort.field) ? sort : undefined;
}

function toCreatePayload(payload: TenantVendorCreatePayload): TenantVendorCreatePayload {
  return {
    tenant_id: payload.tenant_id,
    vendor_id: payload.vendor_id,
    commission_percentage: normalizeOptionalText(payload.commission_percentage),
    notes: normalizeOptionalText(payload.notes),
  };
}
