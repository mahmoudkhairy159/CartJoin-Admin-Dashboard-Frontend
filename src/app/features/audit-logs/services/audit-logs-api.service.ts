import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { AuditLog } from '@domain/models/audit-log.model';
import { AuditLogListQuery } from '../models/audit-log-filters.model';
import { auditLogExportParams, auditLogListParams } from './audit-log-query.util';

/**
 * `Modules/AuditLog/routes/admin-api.php` — exactly three routes, all GET:
 *
 * ```php
 * Route::get('/',        'index');   // permission:audit-logs.show
 * Route::get('/export',  'export');  // permission:audit-logs.export
 * Route::get('/{id}',    'show')->whereNumber('id');
 * ```
 *
 * The module declares **no** write routes and **no** FormRequests, so every
 * mutator inherited from `CrudApiService` is unreachable here and must never
 * be called. `list`, `show` and {@link loadExportRows} are the whole surface.
 */
@Injectable({ providedIn: 'root' })
export class AuditLogsApiService extends CrudApiService<AuditLog, number, AuditLog> {
  constructor(api: ApiClient) {
    super(api, 'audit-logs');
  }

  listRecords(query: AuditLogListQuery = {}): Observable<Paginated<AuditLog> | undefined> {
    return this.list(auditLogListParams(query));
  }

  /**
   * **`GET /audit-logs/export` is not a file download.** It re-runs the
   * filtered query, caps it with `->limit(10000)`, and returns
   * `AuditLogResource::collection($rows)` inside the ordinary success envelope
   * — no CSV, no stream, no job, no `Content-Disposition`.
   *
   * That is neither of the plan §6.5 export patterns, so `<app-export-button>`
   * (which speaks async-job *and* blob-stream) cannot be pointed at it, and
   * the inherited `startExport`/`downloadSyncExport` would both misread the
   * response. This method is the honest shape: a plain read that resolves to
   * an array of rows, which the screen renders in-app and can serialize to a
   * file **in the browser**. See AUDIT-OPEN-1.
   */
  loadExportRows(query: AuditLogListQuery = {}): Observable<readonly AuditLog[]> {
    return this.api
      .get<unknown>('audit-logs/export', { params: toQueryParams(auditLogExportParams(query)) })
      .pipe(map((data) => (Array.isArray(data) ? (data as AuditLog[]) : [])));
  }
}
