import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { AuditLog } from '@domain/models/audit-log.model';
import { AuditLogListQuery } from '../models/audit-log-filters.model';
import { auditLogExportParams, auditLogListParams } from './audit-log-query.util';

/**
 * Audit events are read-only. GET audit-logs/export downloads a workbook.
 * POST on the same path queues a report and also requires reports.export.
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
   * Export the filtered records without paging. The server returns 400 for
   * an empty result and 422 above AuditLogServiceInterface::EXPORT_LIMIT.
   */
  exportFile(query: AuditLogListQuery = {}): Observable<Blob> {
    return this.downloadSyncExport(auditLogExportParams(query));
  }
}
