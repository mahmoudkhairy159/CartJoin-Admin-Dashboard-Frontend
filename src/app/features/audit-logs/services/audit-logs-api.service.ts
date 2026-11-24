import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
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
 * be called. `list`, `show` and {@link exportFile} are the whole surface.
 */
@Injectable({ providedIn: 'root' })
export class AuditLogsApiService extends CrudApiService<AuditLog, number, AuditLog> {
  private readonly queueClient = inject(ApiClient);

  constructor() {
    const api = inject(ApiClient);

    super(api, 'audit-logs');
  }

  queueExport(params: Record<string, string | number>): Observable<{ job_id: string } | undefined> {
    return this.queueClient.post<{ job_id: string }>('audit-logs/export', params);
  }

  listRecords(query: AuditLogListQuery = {}): Observable<Paginated<AuditLog> | undefined> {
    return this.list(auditLogListParams(query));
  }

  /**
   * Synchronous export (C4 pattern B): `GET /audit-logs/export` streams the
   * `.xlsx` for the current filters — chunked, uncapped, no job. Paging keys
   * never travel (AUDIT-OPEN-1 closed 2026-09-10; it was a JSON envelope
   * capped at 10,000 rows before that). A 400 means nothing matched.
   */
  exportFile(query: AuditLogListQuery = {}): Observable<Blob> {
    return this.downloadSyncExport(auditLogExportParams(query));
  }
}
