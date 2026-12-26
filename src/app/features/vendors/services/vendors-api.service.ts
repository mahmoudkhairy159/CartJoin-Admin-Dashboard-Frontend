import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Vendor, VendorListItem } from '@domain/models/vendor.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { validateVendorImportFile } from '@shared/validators/vendor.validators';
import type { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { VendorListQuery } from '../models/vendor-filters.model';
import { VendorCreatePayload, VendorUpdatePayload } from '../models/vendor-payload.model';

export interface SellerApplication {
  reference: string;
  name_en: string;
  name_ar: string;
  owner_name: string;
  email: string;
  phone: string;
}

export interface VendorWriteOptions {
  context?: HttpContext;
}

export type VendorUpdateInput = VendorUpdatePayload;

/** New assignments use active vendors; an edit can still resolve its saved vendor. */
export function activeVendorPicker(api: VendorsApiService): EntitySelectSource {
  return Object.assign(
    (query: { search?: string; per_page: number; page?: number }) =>
      api.listDropdown(query.search, query.per_page, query.page, 1),
    {
      resolve: (id: number) =>
        api
          .show(id)
          .pipe(map((vendor) => (vendor ? { id: vendor.id, name: vendor.name } : undefined))),
    },
  );
}

@Injectable({ providedIn: 'root' })
export class VendorsApiService extends CrudApiService<Vendor, number, VendorListItem> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'vendors', {
      // PUT, not the CrudApiService default of PATCH — verified in
      // Modules/Vendor/routes/admin-api.php (R-005).
      toggleActiveVerb: 'PUT',
      importFileValidator: validateVendorImportFile,
    });
  }

  sellerApplications(page: number) {
    return this.api.get<{ records: SellerApplication[]; last_page: number }>(
      'seller-applications',
      {
        params: { page },
      },
    );
  }

  reviewSeller(reference: string, approve: boolean) {
    return this.api.post<void>(`seller-applications/${reference}/review`, { approve });
  }

  override list(query: VendorListQuery = {}): Observable<Paginated<VendorListItem> | undefined> {
    return this.api.get<Paginated<VendorListItem>>(this.resourcePath, {
      params: toQueryParams(toVendorQueryRecord(query)),
    });
  }

  override listDropdown(
    search?: string,
    perPage = 100,
    page?: number,
    isActive?: 1,
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({ search, per_page: perPage, page, isActive }),
    });
  }

  override create(
    payload: VendorCreatePayload,
    options?: VendorWriteOptions,
  ): Observable<Vendor | undefined>;
  override create(payload: Partial<Vendor> | FormData): Observable<Vendor | undefined>;
  override create(
    payload: VendorCreatePayload | Partial<Vendor> | FormData,
    options: VendorWriteOptions = {},
  ): Observable<Vendor | undefined> {
    if (isFormData(payload)) {
      return this.api.post<Vendor>(this.resourcePath, payload, options);
    }

    return this.api.post<Vendor>(
      this.resourcePath,
      toRequestBody(withoutBlankOptionals(payload)),
      options,
    );
  }

  override update(
    id: number,
    payload: VendorUpdateInput,
    options?: VendorWriteOptions,
  ): Observable<Vendor | undefined>;
  override update(id: number, payload: Partial<Vendor>): Observable<Vendor | undefined>;
  override update(
    id: number,
    payload: VendorUpdateInput | Partial<Vendor>,
    options: VendorWriteOptions = {},
  ): Observable<Vendor | undefined> {
    const requestBody = toRequestBody(payload);

    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }

    return this.api.put<Vendor>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  /** Carries the current list filters so the file matches the screen. */
  override startExport(filters: VendorListQuery = {}): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toVendorQueryRecord(filters));
  }
}

/**
 * The vendors index query: `per_page` snake_case, the three whitelisted
 * filters camelCase — exactly what `VendorFilter` accepts. `sortBy` and
 * `sortDirection` are deliberately absent: the index has no sort parameter
 * (A-001), so even a query carrying sort state from the URL never reaches
 * the wire.
 */
function toVendorQueryRecord(query: VendorListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
  };
}

/**
 * Optional text fields are omitted when blank on create/update; `email` remains
 * required and is always sent.
 */
function withoutBlankOptionals<TPayload extends object>(payload: TPayload): TPayload {
  const { slug, phone, website, ...rest } = payload as TPayload & {
    slug?: string | null;
    phone?: string | null;
    website?: string | null;
  };
  const trimmedSlug = slug?.trim();
  const trimmedPhone = phone?.trim();
  const trimmedWebsite = website?.trim();

  return {
    ...rest,
    ...(trimmedSlug ? { slug: trimmedSlug } : {}),
    ...(trimmedPhone ? { phone: trimmedPhone } : {}),
    ...(trimmedWebsite ? { website: trimmedWebsite } : {}),
  } as TPayload;
}
