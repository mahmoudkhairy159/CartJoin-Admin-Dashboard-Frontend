import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Role, RoleDetail } from '@domain/models/role.model';
import { RoleListQuery } from '../models/role-filters.model';
import { RolePayload, RoleTranslationPayload } from '../models/role-payload.model';
import { normalizeOptionalText } from '@shared/utils/text';

export interface RoleFormPayloadValue {
  en: RoleTranslationPayload;
  ar: RoleTranslationPayload;
  permission_type: RolePermissionType;
  permissions?: readonly string[] | null;
}

export interface RoleWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class RolesApiService extends CrudApiService<Role> {
  // Constructor injection is deliberate: role-form.component.spec.ts builds this
  // service directly (`new RolesApiService({} as never)`) to borrow the pure
  // payload mapper, which no longer works once `inject()` runs at construction.
  // eslint-disable-next-line @angular-eslint/prefer-inject
  constructor(api: ApiClient) {
    super(api, 'roles');
  }

  override list(query: RoleListQuery = {}): Observable<Paginated<Role> | undefined> {
    return this.api.get<Paginated<Role>>(this.resourcePath, {
      params: toQueryParams(toRoleQueryRecord(query)),
    });
  }

  listAll(
    query: { page?: number; per_page?: number; search?: string } = {},
  ): Observable<Paginated<Role> | undefined> {
    return this.api.get<Paginated<Role>>(`${this.resourcePath}/list`, {
      params: toQueryParams({
        search: query.search,
        ...offsetPageParams(query.page, query.per_page),
      }),
    });
  }

  override show(id: number): Observable<RoleDetail | undefined> {
    return this.api.get<RoleDetail>(`${this.resourcePath}/${id}`);
  }

  override create(payload: RolePayload, options?: RoleWriteOptions): Observable<Role | undefined>;
  override create(payload: Partial<Role> | FormData): Observable<Role | undefined>;
  override create(
    payload: RolePayload | Partial<Role> | FormData,
    options: RoleWriteOptions = {},
  ): Observable<Role | undefined> {
    return this.api.post<Role>(this.resourcePath, payload, options);
  }

  override update(
    id: number,
    payload: RolePayload,
    options?: RoleWriteOptions,
  ): Observable<Role | undefined>;
  override update(id: number, payload: Partial<Role>): Observable<Role | undefined>;
  override update(
    id: number,
    payload: RolePayload | Partial<Role>,
    options: RoleWriteOptions = {},
  ): Observable<Role | undefined> {
    return this.api.put<Role>(`${this.resourcePath}/${id}`, payload, options);
  }

  toRolePayload(value: RoleFormPayloadValue): RolePayload {
    const base = {
      en: normalizeTranslation(value.en),
      ar: normalizeTranslation(value.ar),
    };

    if (value.permission_type === RolePermissionType.ALL) {
      return {
        ...base,
        permission_type: 'all',
      };
    }

    return {
      ...base,
      permission_type: 'custom',
      permissions: distinctKeys(value.permissions ?? []),
    };
  }
}

function toRoleQueryRecord(query: RoleListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    sortBy: query.sort?.field,
    sortDirection: query.sort?.direction,
  };
}

function normalizeTranslation(translation: RoleTranslationPayload): RoleTranslationPayload {
  return {
    name: translation.name,
    description: normalizeOptionalText(translation.description),
  };
}

function distinctKeys(keys: readonly string[]): string[] {
  return Array.from(new Set(keys));
}
