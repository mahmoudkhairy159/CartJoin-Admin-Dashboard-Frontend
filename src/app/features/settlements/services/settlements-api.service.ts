import { toQueryParams } from '@core/api/query-params.util';
import {
  SettlementDetail,
  SettlementLine,
  SettlementLinesQuery,
} from '../models/settlement-detail.model';
import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { backgroundPollContext, CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Settlement } from '@domain/models/settlement.model';
import { ExportButtonApi } from '@shared/components/export-button/export-button.component';
import { SettlementListQuery } from '../models/settlement-filters.model';
import { settlementListParams } from './settlement-query.util';

/** Read-only admin settlement endpoints, all gated by settlements.show-all. */
@Injectable({ providedIn: 'root' })
export class SettlementsApiService extends CrudApiService<Settlement> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'settlements');
  }

  getSettlement(id: number): Observable<SettlementDetail | undefined> {
    return this.api.get<SettlementDetail>(`settlements/${id}`);
  }

  listSettlementLines(
    id: number,
    query: SettlementLinesQuery = {},
  ): Observable<Paginated<SettlementLine> | undefined> {
    return this.api.get<Paginated<SettlementLine>>(`settlements/${id}/lines`, {
      params: toQueryParams({
        page: query.page ?? 1,
        per_page: query.per_page ?? 15,
        lineType: query.lineType,
        search: query.search,
      }),
    });
  }

  statementExportSource(statement: Settlement): ExportButtonApi | null {
    const start = new Date(statement.period_start ?? statement.closed_at ?? '');
    const end = Math.max(
      ...[statement.period_end, statement.closed_at, statement.paid_at]
        .filter((date): date is string => !!date)
        .map((date) => new Date(date).getTime())
        .filter(Number.isFinite),
    );
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end)) return null;
    const from = start.toISOString().slice(0, 10);
    const to = new Date(end + 86_400_000).toISOString().slice(0, 10);

    return {
      start: () =>
        this.api
          .post<{ job_id: string }>('settlements/export', {
            tenant_id: statement.tenant_id,
            vendor_id: statement.vendor_id,
            currency_id: statement.currency_id,
            from,
            to,
          })
          .pipe(
            map(
              (result) =>
                result &&
                ({ job_id: result.job_id, status: 'QUEUED', estimated_count: 0 } as const),
            ),
          ),
      status: (id) =>
        this.api
          .get<{
            job_id: string;
            status: 'queued' | 'processing' | 'ready' | 'failed';
            requested_at: string;
            completed_at: string | null;
            expires_at: string;
            reason?: string;
          }>('settlements/exports/' + encodeURIComponent(id), {
            context: backgroundPollContext(),
          })
          .pipe(
            map(
              (result) =>
                result && {
                  ...result,
                  status: (
                    {
                      queued: 'QUEUED',
                      processing: 'PROCESSING',
                      ready: 'COMPLETED',
                      failed: 'FAILED',
                    } as const
                  )[result.status],
                },
            ),
          ),
      download: (id) =>
        this.api.getBlob('settlements/exports/' + encodeURIComponent(id) + '/download'),
    };
  }

  listRecords(query: SettlementListQuery = {}): Observable<Paginated<Settlement> | undefined> {
    return this.list(settlementListParams(query));
  }
}
