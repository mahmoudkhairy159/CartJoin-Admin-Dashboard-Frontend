import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { Administrator, AdministratorListItem } from '@domain/models/admin.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  ExportJobDispatch,
  ExportJobStatus,
  ExportJobStatusResponse,
  ImportDispatch,
  ImportPreviewDispatch,
} from '@domain/models/export-job.model';
import { validateAdminImportFile } from '@shared/validators/admin-auth.validators';
import { AdminListQuery } from '../models/admin-filters.model';
import {
  AdminCreatePayload,
  AdminUpdatePayload,
  ImportAdminsPayload,
} from '../models/admin-payload.model';

export interface AdminWriteOptions {
  context?: HttpContext;
}

export type AdminUpdateInput = AdminUpdatePayload & {
  username?: string | null;
};

@Injectable({ providedIn: 'root' })
export class AdminsApiService extends CrudApiService<Administrator, number, AdministratorListItem> {
  constructor(api: ApiClient) {
    super(api, 'admins');
  }

  override list(
    query: AdminListQuery = {},
  ): Observable<Paginated<AdministratorListItem> | undefined> {
    return this.api.get<Paginated<AdministratorListItem>>(this.resourcePath, {
      params: toQueryParams(toAdminQueryRecord(query)),
    });
  }

  listDropdown(search?: string): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.resourcePath}/list-dropdown`, {
      params: toQueryParams({ search, per_page: 100 }),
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

  toggleStatus(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/toggle-status`);
  }

  startExport(filters: AdminListQuery = {}): Observable<ExportJobDispatch | undefined> {
    return this.api
      .post<unknown>(`${this.resourcePath}/export`, undefined, {
        params: toQueryParams(toAdminQueryRecord(filters)),
      })
      .pipe(map((response) => parseExportJobDispatch(response)));
  }

  exportStatus(jobId: string): Observable<ExportJobStatusResponse | undefined> {
    return this.api
      .get<unknown>(`${this.resourcePath}/export/${jobId}/status`)
      .pipe(map((response) => parseExportJobStatusResponse(response)));
  }

  downloadExport(jobId: string): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/export/${jobId}/download`);
  }

  startImport(payload: ImportAdminsPayload): Observable<ImportDispatch | undefined> {
    const validationError = validateAdminImportFile(payload.file);
    if (validationError) {
      return throwError(() => importFileApiError(validationError));
    }

    return this.api
      .post<unknown>(`${this.resourcePath}/import`, toImportFormData(payload))
      .pipe(map((response) => parseImportDispatch(response)));
  }

  startImportValidation(
    payload: ImportAdminsPayload,
  ): Observable<ImportPreviewDispatch | undefined> {
    const validationError = validateAdminImportFile(payload.file);
    if (validationError) {
      return throwError(() => importFileApiError(validationError));
    }

    return this.api
      .post<unknown>(`${this.resourcePath}/import/validate`, toImportFormData(payload))
      .pipe(map((response) => parseImportPreviewDispatch(response)));
  }

  importValidationStatus(jobId: string): Observable<ExportJobStatusResponse | undefined> {
    return this.api
      .get<unknown>(`${this.resourcePath}/import/validate/${jobId}/status`)
      .pipe(map((response) => parseExportJobStatusResponse(response)));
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

function toImportFormData(payload: ImportAdminsPayload): FormData {
  const formData = new FormData();
  formData.append('file', payload.file);

  if (payload.chunk_size !== undefined) {
    formData.append('chunk_size', String(payload.chunk_size));
  }

  if (payload.override !== undefined) {
    formData.append('override', payload.override === 1 ? '1' : '0');
  }

  return formData;
}

function parseExportJobDispatch(value: unknown): ExportJobDispatch | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'export job dispatch');
  return {
    job_id: requireString(record['job_id'], 'job_id'),
    status: parseExportJobStatus(record['status']),
    estimated_count: requireNumber(record['estimated_count'], 'estimated_count'),
  };
}

function parseImportDispatch(value: unknown): ImportDispatch | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'import dispatch');
  return {
    job_id: requireString(record['job_id'], 'job_id'),
    file_name: requireString(record['file_name'], 'file_name'),
    file_size: requireString(record['file_size'], 'file_size'),
  };
}

function parseImportPreviewDispatch(value: unknown): ImportPreviewDispatch | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'import preview dispatch');
  return {
    job_id: requireString(record['job_id'], 'job_id'),
    status: parseExportJobStatus(record['status']),
    file_name: requireString(record['file_name'], 'file_name'),
    file_size: requireString(record['file_size'], 'file_size'),
  };
}

function parseExportJobStatusResponse(value: unknown): ExportJobStatusResponse | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'export job status');
  const response: ExportJobStatusResponse = {
    job_id: requireString(record['job_id'], 'job_id'),
    status: parseExportJobStatus(record['status']),
    requested_at: requireString(record['requested_at'], 'requested_at'),
    completed_at: readNullableString(record['completed_at'], 'completed_at'),
  };

  if (typeof record['expires_at'] === 'string') {
    response.expires_at = record['expires_at'];
  }

  if (typeof record['row_count'] === 'number') {
    response.row_count = record['row_count'];
  }

  if (isRecord(record['preview'])) {
    response.preview = record['preview'];
  }

  if (typeof record['error'] === 'string') {
    response.error = record['error'];
  }

  return response;
}

function parseExportJobStatus(value: unknown): ExportJobStatus {
  if (
    value === 'QUEUED' ||
    value === 'PROCESSING' ||
    value === 'COMPLETED' ||
    value === 'FAILED' ||
    value === 'EXPIRED'
  ) {
    return value;
  }

  throw new Error(`Invalid export job status: ${String(value)}`);
}

function importFileApiError(message: string): ApiError {
  return {
    statusCode: 422,
    message,
    errors: {
      file: [message],
    },
  };
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`Invalid ${label} payload`);
  }

  return value;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid export job ${field}`);
  }

  return value;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Invalid export job ${field}`);
  }

  return value;
}

function readNullableString(value: unknown, field: string): string | null {
  if (value === null || typeof value === 'string') {
    return value;
  }

  throw new Error(`Invalid export job ${field}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
