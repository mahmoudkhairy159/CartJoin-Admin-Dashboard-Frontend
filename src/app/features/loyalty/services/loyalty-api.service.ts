import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  LoyaltyRiskAlertStatus,
  isLoyaltyRiskAlertStatus,
} from '@domain/enums/loyalty-risk-alert-status';
import {
  LoyaltyPlatformOverview,
  LoyaltyPlatformReconciliation,
  LoyaltyReconciliationQueued,
  LoyaltyRiskAlert,
} from '@domain/models/loyalty.model';
import { positiveIntegerQueryValue, withRequestedPageSize } from '@shared/utils/list-query';
import {
  LoyaltyRiskAlertListQuery,
  clampLoyaltyPageSize,
} from '../models/loyalty-risk-alert-filters.model';

/**
 * The URL uses tenantId. Reconciliation and risk-alert requests keep the
 * tenant_id wire format for older servers. Only a missing selector may
 * launch a platform-wide reconciliation.
 */
@Injectable({ providedIn: 'root' })
export class LoyaltyApiService {
  private readonly api = inject(ApiClient);

  overview(
    page = 1,
    perPage = 15,
    tenantId?: number,
  ): Observable<LoyaltyPlatformOverview | undefined> {
    return this.api.get<LoyaltyPlatformOverview>('loyalty/overview', {
      params: toQueryParams({ page, per_page: perPage, tenantId }),
    });
  }

  /** Submit the scope the administrator confirmed. Each tenant receives a job ID. */
  queueReconciliation(tenantId?: number): Observable<LoyaltyReconciliationQueued | undefined> {
    if (!validReconciliationScope(tenantId)) {
      return throwError(() => new RangeError('Invalid loyalty tenant ID'));
    }
    return this.api.post<LoyaltyReconciliationQueued>(
      'loyalty/reconciliation',
      tenantId === undefined ? {} : { tenant_id: tenantId },
    );
  }

  reconciliationRun(
    jobId: string,
  ): Observable<import('@domain/models/loyalty.model').LoyaltyReconciliationJob | undefined> {
    return this.api.get<import('@domain/models/loyalty.model').LoyaltyReconciliationJob>(
      `loyalty/reconciliation/${jobId}`,
    );
  }

  updateRiskAlert(
    publicId: string,
    status: LoyaltyRiskAlertStatus,
    reason: string,
  ): Observable<unknown> {
    return this.api.patch(`loyalty/risk-alerts/${publicId}`, { status, reason });
  }

  reconciliation(tenantId?: number): Observable<LoyaltyPlatformReconciliation | undefined> {
    if (!validReconciliationScope(tenantId)) {
      return throwError(() => new RangeError('Invalid loyalty tenant ID'));
    }
    return this.api.get<LoyaltyPlatformReconciliation>('loyalty/reconciliation', {
      params: toQueryParams({ tenant_id: tenantId }),
    });
  }

  /** The API omits per_page. Preserve the requested size on short pages. */
  riskAlerts(
    query: LoyaltyRiskAlertListQuery = {},
  ): Observable<Paginated<LoyaltyRiskAlert> | undefined> {
    const perPage = clampLoyaltyPageSize(query.per_page);
    const params: Record<string, QueryParamValue> = {
      page: query.page ?? 1,
      per_page: perPage,
      tenant_id: positiveIntegerQueryValue(query.tenantId),
      status: normalizeStatus(query.status),
    };

    return this.api
      .get<Paginated<LoyaltyRiskAlert>>('loyalty/risk-alerts', { params: toQueryParams(params) })
      .pipe(map((page) => withRequestedPageSize(page, perPage)));
  }
}

function validReconciliationScope(id: number | undefined): boolean {
  return id === undefined || (Number.isSafeInteger(id) && id > 0);
}

function normalizeStatus(value: unknown): LoyaltyRiskAlertStatus | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return isLoyaltyRiskAlertStatus(parsed) ? parsed : undefined;
}
