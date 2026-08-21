import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { TenantOwnersPayload } from '@domain/models/tenant-admin.model';
import { Tenant, TenantListItem } from '@domain/models/tenant.model';
import { UpdateWorkingHoursPayload } from '@domain/models/working-hours.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { validateTenantImportFile } from '@shared/validators/tenant.validators';
import { TenantListQuery } from '../models/tenant-filters.model';
import { TenantCreatePayload, TenantUpdatePayload } from '../models/tenant-payload.model';

export interface TenantWriteOptions {
  context?: HttpContext;
}

/** Accepts a stale `code` so a form model can never resubmit it (FR-021). */
export type TenantUpdateInput = TenantUpdatePayload & {
  code?: string | null;
};

@Injectable({ providedIn: 'root' })
export class TenantsApiService extends CrudApiService<Tenant, number, TenantListItem> {
  constructor(api: ApiClient) {
    super(api, 'tenants', {
      // PUT, not the CrudApiService default of PATCH — verified in
      // Modules/Tenant/routes/admin-api.php (R-005).
      toggleActiveVerb: 'PUT',
      importFileValidator: validateTenantImportFile,
    });
  }

  override list(
    query: TenantListQuery = {},
  ): Observable<Paginated<TenantListItem> | undefined> {
    return this.api.get<Paginated<TenantListItem>>(this.resourcePath, {
      params: toQueryParams(toTenantQueryRecord(query)),
    });
  }

  override create(
    payload: TenantCreatePayload,
    options?: TenantWriteOptions,
  ): Observable<Tenant | undefined>;
  override create(payload: Partial<Tenant> | FormData): Observable<Tenant | undefined>;
  override create(
    payload: TenantCreatePayload | Partial<Tenant> | FormData,
    options: TenantWriteOptions = {},
  ): Observable<Tenant | undefined> {
    if (isFormData(payload)) {
      return this.api.post<Tenant>(this.resourcePath, payload, options);
    }

    return this.api.post<Tenant>(
      this.resourcePath,
      toRequestBody(withoutBlankOptionals(payload)),
      options,
    );
  }

  override update(
    id: number,
    payload: TenantUpdateInput,
    options?: TenantWriteOptions,
  ): Observable<Tenant | undefined>;
  override update(id: number, payload: Partial<Tenant>): Observable<Tenant | undefined>;
  override update(
    id: number,
    payload: TenantUpdateInput | Partial<Tenant>,
    options: TenantWriteOptions = {},
  ): Observable<Tenant | undefined> {
    const { code: _code, ...rest } = payload;
    const requestBody = toRequestBody(rest);

    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }

    return this.api.put<Tenant>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** Carries the current list filters so the file matches the screen. */
  override startExport(filters: TenantListQuery = {}): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toTenantQueryRecord(filters));
  }

  /**
   * Blind overwrite of the tenant's trading week. Action-before-id path
   * (R-107) — `CrudApiService` has no shape for it, so the path is written out.
   */
  updateWorkingHours(
    id: number,
    payload: UpdateWorkingHoursPayload,
  ): Observable<undefined> {
    return this.api.put<undefined>(
      `${this.resourcePath}/update-working-hours/${id}`,
      payload,
    ) as Observable<undefined>;
  }

  /**
   * Blind overwrite of the tenant's owner set. Empty `owner_ids` never reaches
   * the wire (B-003) — rejected here before dispatch.
   */
  updateOwners(id: number, payload: TenantOwnersPayload): Observable<undefined> {
    if (!payload.owner_ids.length) {
      return throwError(() => emptyOwnersApiError());
    }
    return this.api.put<undefined>(
      `${this.resourcePath}/update-owners/${id}`,
      payload,
    ) as Observable<undefined>;
  }
}

function emptyOwnersApiError(): ApiError {
  return {
    statusCode: 422,
    message: 'tenants.owners.emptyBlocked',
    errors: { owner_ids: ['tenants.owners.emptyBlocked'] },
  };
}

/**
 * The tenants index query: `per_page` snake_case, the three whitelisted
 * filters camelCase — exactly what `TenantFilter` accepts. `sortBy` and
 * `sortDirection` are deliberately absent: the index has no sort parameter
 * (A-001), so even a query carrying sort state from the URL never reaches
 * the wire.
 */
function toTenantQueryRecord(query: TenantListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    type: query.type,
    isActive: query.isActive,
  };
}

/**
 * `code` and `email` are `nullable` on create, so a blank one is omitted rather
 * than sent as `null`/`""` — only the update path sends an explicit `null`, to
 * clear a value that was set before.
 */
function withoutBlankOptionals<TPayload extends object>(payload: TPayload): TPayload {
  const { code, email, ...rest } = payload as TPayload & {
    code?: string | null;
    email?: string | null;
  };
  const trimmedCode = code?.trim();
  const trimmedEmail = email?.trim();

  return {
    ...rest,
    ...(trimmedCode ? { code: trimmedCode } : {}),
    ...(trimmedEmail ? { email: trimmedEmail } : {}),
  } as TPayload;
}
