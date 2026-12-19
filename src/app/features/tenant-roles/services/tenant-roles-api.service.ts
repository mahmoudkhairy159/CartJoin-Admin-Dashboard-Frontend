import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRole, TenantRoleListItem } from '@domain/models/tenant-role.model';
import { normalizeOptionalText } from '@shared/utils/text';
import { TenantRoleListQuery } from '../models/tenant-role-filters.model';
import {
  TenantRoleCreatePayload,
  TenantRoleTranslationPayload,
  TenantRoleUpdatePayload,
} from '../models/tenant-role-payload.model';
import { TenantPermissionKey } from '../models/tenant-permission.model';

export interface TenantRoleWriteOptions {
  context?: HttpContext;
}

interface TenantRoleFormValueBase {
  en: TenantRoleTranslationPayload;
  ar: TenantRoleTranslationPayload;
  permission_type: TenantRolePermissionType;
  permissions?: readonly TenantPermissionKey[] | null;
}

export interface TenantRoleCreateFormValue extends TenantRoleFormValueBase {
  tenant_id: number;
}

export interface TenantRoleUpdateFormValue extends TenantRoleFormValueBase {
  /** Accepted only so a stale create-form model can be stripped at the boundary. */
  tenant_id?: number;
}

@Injectable({ providedIn: 'root' })
export class TenantRolesApiService extends CrudApiService<TenantRole, number, TenantRoleListItem> {
  /** No role export route exists (FR-018); shadow inherited bulk helpers. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;

  // Constructor injection is deliberate: tenant-role-form.component.spec.ts
  // builds this service directly (`new TenantRolesApiService({} as never)`) to
  // borrow the pure payload mappers, which no longer works once `inject()` runs
  // at construction.
  // eslint-disable-next-line @angular-eslint/prefer-inject
  constructor(api: ApiClient) {
    super(api, 'tenant-roles');
  }

  override list(
    query: TenantRoleListQuery = {},
  ): Observable<Paginated<TenantRoleListItem> | undefined> {
    return this.api.get<Paginated<TenantRoleListItem>>(this.resourcePath, {
      params: toQueryParams(toTenantRoleQueryRecord(query)),
    });
  }

  listAll(
    tenantId: number,
    query: { page?: number; per_page?: number; search?: string } = {},
  ): Observable<Paginated<TenantRoleListItem> | undefined> {
    return this.api.get<Paginated<TenantRoleListItem>>(`${this.resourcePath}/all`, {
      params: toQueryParams({
        tenantId,
        search: query.search,
        ...offsetPageParams(query.page, query.per_page),
      }),
    });
  }

  override create(
    payload: TenantRoleCreatePayload,
    options?: TenantRoleWriteOptions,
  ): Observable<TenantRole | undefined>;
  override create(payload: Partial<TenantRole> | FormData): Observable<TenantRole | undefined>;
  override create(
    payload: TenantRoleCreatePayload | Partial<TenantRole> | FormData,
    options: TenantRoleWriteOptions = {},
  ): Observable<TenantRole | undefined> {
    return this.api.post<TenantRole>(this.resourcePath, payload, options);
  }

  override update(
    id: number,
    payload: TenantRoleUpdatePayload & { tenant_id?: number },
    options?: TenantRoleWriteOptions,
  ): Observable<TenantRole | undefined>;
  override update(id: number, payload: Partial<TenantRole>): Observable<TenantRole | undefined>;
  override update(
    id: number,
    payload: (TenantRoleUpdatePayload & { tenant_id?: number }) | Partial<TenantRole>,
    options: TenantRoleWriteOptions = {},
  ): Observable<TenantRole | undefined> {
    const { tenant_id: _tenantId, ...requestPayload } = payload as TenantRoleUpdatePayload & {
      tenant_id?: number;
    };
    return this.api.put<TenantRole>(`${this.resourcePath}/${id}`, requestPayload, options);
  }

  toCreatePayload(value: TenantRoleCreateFormValue): TenantRoleCreatePayload {
    return {
      tenant_id: value.tenant_id,
      ...toRolePayload(value),
    };
  }

  toUpdatePayload(value: TenantRoleUpdateFormValue): TenantRoleUpdatePayload {
    return toRolePayload(value);
  }
}

function toTenantRoleQueryRecord(query: TenantRoleListQuery): Record<string, QueryParamValue> {
  const sort = allowedSort(query.sort);
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    tenantId: query.tenantId,
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

function allowedSort(sort: TenantRoleListQuery['sort']): TenantRoleListQuery['sort'] | undefined {
  return sort && ['id', 'created_at', 'updated_at'].includes(sort.field) ? sort : undefined;
}

function toRolePayload(value: TenantRoleFormValueBase): TenantRoleUpdatePayload {
  const translations = {
    en: normalizeTranslation(value.en),
    ar: normalizeTranslation(value.ar),
  };

  if (value.permission_type === TenantRolePermissionType.ALL) {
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
  translation: TenantRoleTranslationPayload,
): TenantRoleTranslationPayload {
  return {
    name: translation.name,
    description: normalizeOptionalText(translation.description),
  };
}
