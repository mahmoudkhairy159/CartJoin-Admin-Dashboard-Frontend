import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  GiftCardDeskCommand,
  GiftCardDeskKind,
  GiftCardMigrationStatus,
  GiftCardOperationCase,
  GiftCardReconciliationRun,
  GiftCardRunsPage,
} from '../models/gift-card-operations.model';

@Injectable({ providedIn: 'root' })
export class GiftCardOperationsApiService {
  private readonly api = inject(ApiClient);

  cases(
    kind: GiftCardDeskKind,
    options: {
      page: number;
      per_page: number;
      tenantId?: number;
      status?: string;
      severity?: string;
    },
  ) {
    return this.api.get<Paginated<GiftCardOperationCase>>(`gift-card-${kind}-cases`, {
      params: toQueryParams(options),
    });
  }

  case(kind: GiftCardDeskKind, id: string, tenantId?: number) {
    return this.api.get<GiftCardOperationCase>(
      `gift-card-${kind}-cases/${encodeURIComponent(id)}`,
      {
        params: toQueryParams({ tenantId }),
      },
    );
  }

  command(
    kind: GiftCardDeskKind,
    id: string,
    action: GiftCardDeskCommand,
    version: number,
    reason?: string,
    assigneeId?: number,
  ) {
    return this.api.post<GiftCardOperationCase>(
      `gift-card-${kind}-cases/${encodeURIComponent(id)}/${action}`,
      {
        version,
        ...(reason ? { reason } : {}),
        ...(assigneeId === undefined ? {} : { assignee_id: assigneeId }),
      },
    );
  }

  runs(page: number, perPage: number, tenantId?: number) {
    return this.api.get<GiftCardRunsPage>('gift-card-reconciliation-runs', {
      params: toQueryParams({ page, per_page: perPage, tenantId }),
    });
  }

  run(id: string, page: number, tenantId?: number) {
    return this.api.get<GiftCardReconciliationRun>(
      `gift-card-reconciliation-runs/${encodeURIComponent(id)}`,
      {
        params: toQueryParams({ page, per_page: 25, tenantId }),
      },
    );
  }

  startRun(tenantId: number, idempotencyKey: string) {
    return this.api.post<GiftCardReconciliationRun>('gift-card-reconciliation-runs', {
      tenantId,
      idempotency_key: idempotencyKey,
    });
  }

  migrationStatus(tenantId?: number) {
    return this.api.get<GiftCardMigrationStatus>('gift-card-security-alerts', {
      params: toQueryParams({ tenantId }),
    });
  }
}
