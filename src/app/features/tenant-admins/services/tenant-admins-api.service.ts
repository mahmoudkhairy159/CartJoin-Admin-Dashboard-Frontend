/**
 * Minimal tenant-administrators API surface for the owners editor (R-103).
 *
 * ⚠️ Feature 005 **extends** this service with full CRUD rather than creating
 * a second one (OPEN-13). Keep `listByTenant` when the rest of the resource
 * lands — do not replace this file.
 */
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { TenantAdminOption } from '@domain/models/tenant-admin.model';

export interface TenantAdminListQuery {
  page?: number;
  per_page?: number;
  search?: string;
}

@Injectable({ providedIn: 'root' })
export class TenantAdminsApiService {
  private readonly resourcePath = 'tenant-admins';

  constructor(private readonly api: ApiClient) {}

  /**
   * Administrators belonging to one tenant. The route puts the literal segment
   * first — `tenant-admins/tenant/{tenantId}` (R-106).
   */
  listByTenant(
    tenantId: number,
    query: TenantAdminListQuery = {},
  ): Observable<Paginated<TenantAdminOption> | undefined> {
    const params: Record<string, QueryParamValue> = {
      page: query.page,
      per_page: query.per_page,
      search: query.search,
    };
    return this.api.get<Paginated<TenantAdminOption>>(
      `${this.resourcePath}/tenant/${tenantId}`,
      { params: toQueryParams(params) },
    );
  }
}
