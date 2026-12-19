import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRole, VendorRoleListItem } from '@domain/models/vendor-role.model';
import { normalizeOptionalText } from '@shared/utils/text';
import { VendorRoleListQuery } from '../models/vendor-role-filters.model';
import {
  VendorRoleCreatePayload,
  VendorRoleTranslationPayload,
  VendorRoleUpdatePayload,
} from '../models/vendor-role-payload.model';
import { VendorAclPermissionKey } from '../models/vendor-permission.model';

export interface VendorRoleWriteOptions {
  context?: HttpContext;
}

interface VendorRoleFormValueBase {
  en: VendorRoleTranslationPayload;
  ar: VendorRoleTranslationPayload;
  permission_type: VendorRolePermissionType;
  permissions?: readonly VendorAclPermissionKey[] | null;
}

export interface VendorRoleCreateFormValue extends VendorRoleFormValueBase {
  vendor_id: number;
}

export interface VendorRoleUpdateFormValue extends VendorRoleFormValueBase {
  /** Accepted only so a stale create-form model can be stripped at the boundary. */
  vendor_id?: number;
}

@Injectable({ providedIn: 'root' })
export class VendorRolesApiService extends CrudApiService<VendorRole, number, VendorRoleListItem> {
  /** No role export route exists; shadow inherited bulk helpers. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;

  // Constructor injection is deliberate: vendor-role-form.component.spec.ts
  // builds this service directly (`new VendorRolesApiService({} as never)`) to
  // borrow the pure payload mappers, which no longer works once `inject()` runs
  // at construction.
  // eslint-disable-next-line @angular-eslint/prefer-inject
  constructor(api: ApiClient) {
    super(api, 'vendor-roles');
  }

  override list(
    query: VendorRoleListQuery = {},
  ): Observable<Paginated<VendorRoleListItem> | undefined> {
    return this.api.get<Paginated<VendorRoleListItem>>(this.resourcePath, {
      params: toQueryParams(toVendorRoleQueryRecord(query)),
    });
  }

  listAll(
    vendorId: number,
    query: { page?: number; per_page?: number; search?: string } = {},
  ): Observable<Paginated<VendorRoleListItem> | undefined> {
    return this.api
      .get<Paginated<VendorRoleListItem>>(`${this.resourcePath}/all`, {
        params: toQueryParams({
          vendorId,
          search: query.search,
          ...offsetPageParams(query.page, query.per_page),
        }),
      })
      .pipe(
        map((page) =>
          page
            ? { ...page, items: page.items.filter((role) => role.vendor_id === vendorId) }
            : undefined,
        ),
      );
  }

  override create(
    payload: VendorRoleCreatePayload,
    options?: VendorRoleWriteOptions,
  ): Observable<VendorRole | undefined>;
  override create(payload: Partial<VendorRole> | FormData): Observable<VendorRole | undefined>;
  override create(
    payload: VendorRoleCreatePayload | Partial<VendorRole> | FormData,
    options: VendorRoleWriteOptions = {},
  ): Observable<VendorRole | undefined> {
    return this.api.post<VendorRole>(this.resourcePath, payload, options);
  }

  override update(
    id: number,
    payload: VendorRoleUpdatePayload & { vendor_id?: number },
    options?: VendorRoleWriteOptions,
  ): Observable<VendorRole | undefined>;
  override update(id: number, payload: Partial<VendorRole>): Observable<VendorRole | undefined>;
  override update(
    id: number,
    payload: (VendorRoleUpdatePayload & { vendor_id?: number }) | Partial<VendorRole>,
    options: VendorRoleWriteOptions = {},
  ): Observable<VendorRole | undefined> {
    const { vendor_id: _vendorId, ...requestPayload } = payload as VendorRoleUpdatePayload & {
      vendor_id?: number;
    };
    return this.api.put<VendorRole>(`${this.resourcePath}/${id}`, requestPayload, options);
  }

  toCreatePayload(value: VendorRoleCreateFormValue): VendorRoleCreatePayload {
    return {
      vendor_id: value.vendor_id,
      ...toRolePayload(value),
    };
  }

  toUpdatePayload(value: VendorRoleUpdateFormValue): VendorRoleUpdatePayload {
    return toRolePayload(value);
  }
}

function toVendorRoleQueryRecord(query: VendorRoleListQuery): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    vendorId: query.vendorId,
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function allowedSort(sort: VendorRoleListQuery['sort']): VendorRoleListQuery['sort'] | undefined {
  return sort && ['id', 'created_at', 'updated_at'].includes(sort.field) ? sort : undefined;
}

function toRolePayload(value: VendorRoleFormValueBase): VendorRoleUpdatePayload {
  const translations = {
    en: normalizeTranslation(value.en),
    ar: normalizeTranslation(value.ar),
  };

  if (value.permission_type === VendorRolePermissionType.ALL) {
    return {
      ...translations,
      permission_type: 'all',
    };
  }

  return {
    ...translations,
    permission_type: 'custom',
    permissions: Array.from(new Set(value.permissions ?? [])),
  };
}

function normalizeTranslation(
  translation: VendorRoleTranslationPayload,
): VendorRoleTranslationPayload {
  return {
    name: translation.name,
    description: normalizeOptionalText(translation.description),
  };
}
