import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import type { ServiceCaseStatus } from '@domain/enums/service-case-status';
import { CodExceptionPage } from './cod-exception.model';
import {
  CaseCommand,
  CaseEvent,
  OperationsListQuery,
  OperationsSummary,
  QueueItem,
  QueueKey,
  ServiceCase,
} from './operations.models';
import { ReconciliationCase, ReconciliationSelection } from './reconciliation.models';

@Injectable({ providedIn: 'root' })
export class OperationsApiService extends CrudApiService<ServiceCase> {
  private readonly base = 'marketplace-operations';
  override readonly create = undefined as never;
  override readonly update = undefined as never;
  override readonly updateMultipart = undefined as never;
  override readonly destroy = undefined as never;
  override readonly toggleActive = undefined as never;
  override readonly listDropdown = undefined as never;
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly downloadSyncExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    super(inject(ApiClient), 'marketplace-operations/cases');
  }
  listRecords(query: OperationsListQuery = {}) {
    return this.list({
      page: query.page ?? 1,
      per_page: Math.min(100, Math.max(1, query.per_page ?? 15)),
      search: query.search?.trim(),
      case_status: query.case_status,
      kind: query.kind,
      tenantId: query.tenantId,
    });
  }
  summary(tenantId?: number | null) {
    return this.api.get<OperationsSummary>(`${this.base}/summary`, {
      params: tenantId ? { tenantId } : {},
    });
  }
  reviewers(caseId: number) {
    return this.api.get<{ id: number; name: string }[]>(`${this.base}/cases/${caseId}/reviewers`);
  }
  review(id: number, command: CaseCommand & { outcome: ServiceCaseStatus }) {
    return this.api.post<ServiceCase>(`${this.base}/cases/${id}/review`, command);
  }
  assign(id: number, command: CaseCommand & { owner_id: number; due_at?: string | null }) {
    return this.api.put<ServiceCase>(`${this.base}/cases/${id}/assignment`, command);
  }
  events(id: number, beforeId: number) {
    return this.api.get<{ items: CaseEvent[]; next_before_id: number | null }>(
      `${this.base}/cases/${id}/events`,
      { params: { before_id: beforeId } },
    );
  }
  queue(key: QueueKey, page = 1, tenantId?: number | null) {
    return this.api.get<Paginated<QueueItem>>(`${this.base}/queues/${key}`, {
      params: { page, ...(tenantId ? { tenantId } : {}) },
    });
  }

  reconciliationDetail({ queue, id, tenantId }: ReconciliationSelection) {
    return this.api.get<ReconciliationCase>(`${queue}/${encodeURIComponent(id)}`, {
      params: { tenant_id: tenantId },
    });
  }

  codStatementExceptions(tenantId: number, page: number) {
    return this.api.get<CodExceptionPage>('shipping-providers/bosta/statement-exceptions', {
      params: { tenant_id: tenantId, page, per_page: 15 },
    });
  }
}
