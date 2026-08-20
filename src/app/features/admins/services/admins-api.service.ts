import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Administrator, AdministratorListItem } from '@domain/models/admin.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { validateAdminImportFile } from '@shared/validators/admin-auth.validators';
import { AdminListQuery } from '../models/admin-filters.model';
import { AdminCreatePayload, AdminUpdatePayload } from '../models/admin-payload.model';

export interface AdminWriteOptions {
  context?: HttpContext;
}

export type AdminUpdateInput = AdminUpdatePayload & {
  username?: string | null;
};

@Injectable({ providedIn: 'root' })
export class AdminsApiService extends CrudApiService<Administrator, number, AdministratorListItem> {
  constructor(api: ApiClient) {
    super(api, 'admins', {
      // Admins expose POST /toggle-status rather than the usual
      // PATCH /toggle-is-active — verified in Modules/Admin/routes/admin-api.php.
      toggleActiveVerb: 'POST',
      toggleActivePath: 'toggle-status',
      importFileValidator: validateAdminImportFile,
    });
  }

  override list(
    query: AdminListQuery = {},
  ): Observable<Paginated<AdministratorListItem> | undefined> {
    return this.api.get<Paginated<AdministratorListItem>>(this.resourcePath, {
      params: toQueryParams(toAdminQueryRecord(query)),
    });
  }

  override create(
    payload: AdminCreatePayload,
    options?: AdminWriteOptions,
  ): Observable<Administrator | undefined>;
  override create(
    payload: Partial<Administrator> | FormData,
  ): Observable<Administrator | undefined>;
  override create(
    payload: AdminCreatePayload | Partial<Administrator> | FormData,
    options: AdminWriteOptions = {},
  ): Observable<Administrator | undefined> {
    if (isFormData(payload)) {
      return this.api.post<Administrator>(this.resourcePath, payload, options);
    }

    const requestPayload = isAdminCreatePayload(payload)
      ? toCreateRequestPayload(payload)
      : payload;
    return this.api.post<Administrator>(this.resourcePath, toRequestBody(requestPayload), options);
  }

  override update(
    id: number,
    payload: AdminUpdateInput,
    options?: AdminWriteOptions,
  ): Observable<Administrator | undefined>;
  override update(
    id: number,
    payload: Partial<Administrator>,
  ): Observable<Administrator | undefined>;
  override update(
    id: number,
    payload: AdminUpdateInput | Partial<Administrator>,
    options: AdminWriteOptions = {},
  ): Observable<Administrator | undefined> {
    const requestPayload = toUpdateRequestPayload(payload);
    const requestBody = toRequestBody(requestPayload);

    if (isFormData(requestBody)) {
      return this.updateMultipart(id, requestBody, options);
    }

    return this.api.put<Administrator>(`${this.resourcePath}/${id}`, requestBody, options);
  }

  // No deactivate(): POST /admins/{id}/deactivate is deliberately not called
  // from this app. Deactivation goes through toggleStatus().
  reactivate(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/reactivate`);
  }

  /** Named for the admins route (`toggle-status`); delegates to the shared verb-aware call. */
  toggleStatus(id: number): Observable<void | undefined> {
    return this.toggleActive(id);
  }

  /** Carries the current list filters so the file matches the screen. */
  override startExport(filters: AdminListQuery = {}): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toAdminQueryRecord(filters));
  }
}

function toAdminQueryRecord(query: AdminListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
    roleId: query.roleId,
    blocked: query.blocked,
    sortBy: query.sort?.field,
    sortDirection: query.sort?.direction,
  };
}

function toCreateRequestPayload(payload: AdminCreatePayload): AdminCreatePayload {
  const { username, ...rest } = payload;
  const trimmedUsername = username?.trim();

  return trimmedUsername
    ? {
        ...rest,
        username: trimmedUsername,
      }
    : rest;
}

function toUpdateRequestPayload(
  payload: AdminUpdateInput | Partial<Administrator>,
): AdminUpdatePayload {
  const {
    username: _username,
    password,
    password_confirmation,
    ...rest
  } = payload as AdminUpdateInput;
  const requestPayload = { ...rest } as AdminUpdatePayload;
  const changesPassword = hasText(password) || hasText(password_confirmation);

  if (changesPassword) {
    requestPayload.password = password ?? '';
    requestPayload.password_confirmation = password_confirmation ?? '';
  }

  return requestPayload;
}

function toRequestBody<TPayload extends object>(payload: TPayload): TPayload | FormData {
  if (!hasImage(payload)) {
    const { image: _image, ...jsonPayload } = payload as TPayload & { image?: File };
    return jsonPayload as TPayload;
  }

  const formData = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    appendFormValue(formData, key, value);
  });
  return formData;
}

function appendFormValue(formData: FormData, key: string, value: unknown): void {
  if (value === undefined) {
    return;
  }

  if (value === null) {
    formData.append(key, '');
    return;
  }

  formData.append(key, value instanceof File ? value : String(value));
}

function isAdminCreatePayload(payload: Partial<Administrator>): payload is AdminCreatePayload {
  return (
    typeof payload.name === 'string' &&
    typeof payload.email === 'string' &&
    typeof payload.phone === 'string' &&
    typeof (payload as Partial<AdminCreatePayload>).password === 'string' &&
    typeof (payload as Partial<AdminCreatePayload>).password_confirmation === 'string'
  );
}

function isFormData(value: unknown): value is FormData {
  return value instanceof FormData;
}

function hasImage(payload: object): payload is { image: File } {
  return 'image' in payload && (payload as { image?: unknown }).image instanceof File;
}

function hasText(value: string | null | undefined): boolean {
  return !!value?.trim();
}
