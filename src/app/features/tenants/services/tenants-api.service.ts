import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantOwnersPayload } from '@domain/models/tenant-admin.model';
import {
  Tenant,
  TenantDeletionPreview,
  TenantLifecycle,
  TenantLifecycleAction,
  TenantListItem,
} from '@domain/models/tenant.model';
import { UpdateWorkingHoursPayload } from '@domain/models/working-hours.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import type {
  EntitySelectQuery,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { validateTenantImportFile } from '@shared/validators/tenant.validators';
import { TenantListQuery } from '../models/tenant-filters.model';
import { TenantCreatePayload, TenantUpdatePayload } from '../models/tenant-payload.model';

export interface TenantWriteOptions {
  context?: HttpContext;
  idempotencyKey?: string;
}

/** Accepts a stale `code` so a form model can never resubmit it (FR-021). */
export type TenantUpdateInput = TenantUpdatePayload & {
  code?: string | null;
};

@Injectable({ providedIn: 'root' })
export class TenantsApiService extends CrudApiService<Tenant, number, TenantListItem> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'tenants', {
      // PUT, not the CrudApiService default of PATCH — verified in
      // Modules/Tenant/routes/admin-api.php (R-005).
      toggleActiveVerb: 'PUT',
      importFileValidator: validateTenantImportFile,
    });
  }

  override list(query: TenantListQuery = {}): Observable<Paginated<TenantListItem> | undefined> {
    return this.api.get<Paginated<TenantListItem>>(this.resourcePath, {
      params: toQueryParams(toTenantQueryRecord(query)),
    });
  }

  override listDropdown(
    search?: string,
    perPage = 100,
    page?: number,
    id?: number,
    isActive?: 1,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({ search, per_page: perPage, page, id, isActive }),
    });
  }

  listApprovedForVendorDropdown(
    vendorId: number,
    search?: string,
    perPage = 100,
    page?: number,
    id?: number,
    isActive?: 1,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({ search, per_page: perPage, page, id, vendorId, isActive }),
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
    const { idempotencyKey, context } = options;
    const requestOptions = idempotencyKey
      ? { context, headers: { 'Idempotency-Key': idempotencyKey } }
      : options;
    if (isFormData(payload)) {
      return this.api.post<Tenant>(this.resourcePath, payload, requestOptions);
    }

    return this.api.post<Tenant>(
      this.resourcePath,
      toRequestBody(withoutBlankOptionals(payload)),
      requestOptions,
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

  lifecycle(id: number): Observable<TenantLifecycle | undefined> {
    return this.api.get<TenantLifecycle>(`${this.resourcePath}/${id}/lifecycle`);
  }

  changeLifecycle(
    id: number,
    action: TenantLifecycleAction,
    reason: string,
    expectedVersion: number,
  ) {
    return this.api.post<TenantLifecycle>(`${this.resourcePath}/${id}/lifecycle`, {
      action,
      reason,
      expected_version: expectedVersion,
    });
  }

  deletionPreview(id: number): Observable<TenantDeletionPreview | undefined> {
    return this.api.get<TenantDeletionPreview>(`${this.resourcePath}/${id}/deletion-preview`);
  }

  /** Replace-all trading week using the action-before-id route (R-107). */
  updateWorkingHours(id: number, payload: UpdateWorkingHoursPayload): Observable<undefined> {
    return this.api.put<undefined>(
      `${this.resourcePath}/update-working-hours/${id}`,
      payload,
    ) as Observable<undefined>;
  }

  /** Replace-all owner set; the backend accepts an empty array. */
  updateOwners(id: number, payload: TenantOwnersPayload): Observable<undefined> {
    return this.api.put<undefined>(
      `${this.resourcePath}/update-owners/${id}`,
      payload,
    ) as Observable<undefined>;
  }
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
    vendorId: query.vendorId,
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

export function tenantPicker(
  api: Pick<TenantsApiService, 'listDropdown' | 'listApprovedForVendorDropdown'>,
  vendorId?: () => number | null,
  activeOnly = false,
): EntitySelectSource {
  const request = ({ search, per_page, page }: EntitySelectQuery, id?: number) => {
    const vendor = vendorId?.();
    const isActive = activeOnly && id === undefined ? 1 : undefined;
    return vendor === undefined || vendor === null
      ? api.listDropdown(search, per_page, page, id, isActive)
      : api.listApprovedForVendorDropdown(vendor, search, per_page, page, id, isActive);
  };

  return Object.assign((query: EntitySelectQuery) => request(query), {
    resolve: (id: number) =>
      request({ per_page: 1, page: 1 }, id).pipe(
        map((result) => result?.items.find((option) => option.id === id)),
      ),
  });
}
