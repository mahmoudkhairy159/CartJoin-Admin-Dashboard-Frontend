import { DOCUMENT } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocument } from '@domain/models/vendor-document.model';
import { toListQueryParams } from '@shared/utils/list-query';
import { openDocumentLink } from '@shared/utils/open-document-link';
import { VendorDocumentListQuery } from '../models/vendor-document-filters.model';
import {
  VendorDocumentCreatePayload,
  VendorDocumentUpdatePayload,
} from '../models/vendor-document-payload.model';

export interface VendorDocumentWriteOptions {
  context?: HttpContext;
}

@Injectable({ providedIn: 'root' })
export class VendorDocumentsApiService extends CrudApiService<VendorDocument> {
  private readonly document = inject(DOCUMENT);
  /** No export/import route exists on this controller. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    const api = inject(ApiClient);

    super(api, 'vendor-documents');
  }

  openFile(id: number): Observable<void> {
    return openDocumentLink(this.document, () => this.show(id));
  }

  override list(
    query: VendorDocumentListQuery = {},
  ): Observable<Paginated<VendorDocument> | undefined> {
    return this.api.get<Paginated<VendorDocument>>(this.resourcePath, {
      params: toQueryParams(toListQueryParams(query as Readonly<Record<string, unknown>>)),
    });
  }

  /**
   * Always multipart: `path` is a `required|file` rule, so there is no JSON
   * branch on create the way there is for a vendor logo.
   */
  override create(
    payload: VendorDocumentCreatePayload,
    options?: VendorDocumentWriteOptions,
  ): Observable<VendorDocument | undefined>;
  override create(
    payload: Partial<VendorDocument> | FormData,
  ): Observable<VendorDocument | undefined>;
  override create(
    payload: VendorDocumentCreatePayload | Partial<VendorDocument> | FormData,
    options: VendorDocumentWriteOptions = {},
  ): Observable<VendorDocument | undefined> {
    const body = payload instanceof FormData ? payload : toDocumentFormData(payload);
    return this.api.post<VendorDocument>(this.resourcePath, body, options);
  }

  /**
   * `POST` + `_method=PUT` whenever a replacement file is attached: the route
   * declares `PUT`, but PHP does not populate `$_FILES` for a real `PUT` body,
   * so the file would be silently dropped without the spoof. With no new file
   * the request stays a plain JSON `PUT`, which leaves the stored one intact
   * (every update rule is `sometimes`).
   */
  override update(
    id: number,
    payload: VendorDocumentUpdatePayload,
    options?: VendorDocumentWriteOptions,
  ): Observable<VendorDocument | undefined>;
  override update(
    id: number,
    payload: Partial<VendorDocument>,
  ): Observable<VendorDocument | undefined>;
  override update(
    id: number,
    payload: VendorDocumentUpdatePayload | Partial<VendorDocument>,
    options: VendorDocumentWriteOptions = {},
  ): Observable<VendorDocument | undefined> {
    if (hasFile(payload)) {
      return this.updateMultipart(id, toDocumentFormData(payload), options);
    }
    return this.api.put<VendorDocument>(`${this.resourcePath}/${id}`, payload, options);
  }

  /**
   * `UpdateVendorDocumentStatusRequest` requires an explicit `status` on both
   * actions even though the route already names the outcome.
   */
  approve(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/approve`, {
      status: VendorDocumentStatus.APPROVED,
    });
  }

  reject(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/${id}/reject`, {
      status: VendorDocumentStatus.REJECTED,
    });
  }
}

function hasFile(payload: object): payload is { path: File } {
  return 'path' in payload && (payload as { path?: unknown }).path instanceof File;
}

/** Skips `undefined` so an untouched field is absent rather than the string "undefined". */
function toDocumentFormData(payload: object): FormData {
  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined) {
      return;
    }
    if (value instanceof File) {
      formData.append(key, value);
      return;
    }
    formData.append(key, value === null ? '' : String(value));
  });

  return formData;
}
