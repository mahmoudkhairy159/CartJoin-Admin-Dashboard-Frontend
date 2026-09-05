import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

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
  LoyaltyRiskAlert,
} from '@domain/models/loyalty.model';
import { positiveIntegerQueryValue, withRequestedPageSize } from '@shared/utils/list-query';
import {
  LoyaltyRiskAlertListQuery,
  clampLoyaltyPageSize,
} from '../models/loyalty-risk-alert-filters.model';

/**
 * `Modules/Loyalty/routes/admin-api.php` — exactly three routes, all GET:
 *
 * ```php
 * Route::get('overview',       …)->middleware('permission:loyalty.programs.show-all');
 * Route::get('reconciliation', …)->middleware('permission:loyalty.reconcile');
 * Route::get('risk-alerts',    …)->middleware('permission:loyalty.risk-monitor');
 * ```
 *
 * **This service composes `ApiClient` instead of extending `CrudApiService`.**
 * CLAUDE.md hard rule 9 requires components to go through a feature API service
 * rather than `HttpClient`, which this satisfies; what it does not require is
 * the CRUD base class, and here that base would be actively wrong. There is no
 * resource path — the three endpoints are siblings under `loyalty/`, none is a
 * collection of one entity — and there is no `store`, `update`, `destroy`,
 * `show`, `toggle`, `listDropdown` or `export` route on this guard at all.
 * Inheriting eight mutators that would each 405 (or worse, hit an unrelated
 * tenant-guard path) is a larger hazard than the small amount of code reuse it
 * would buy.
 *
 * Two contract irregularities are owned here rather than leaking upward:
 *
 * 1. **snake_case at the wire edge.** `/reconciliation` and `/risk-alerts`
 *    read `tenant_id` (and `status`) off `$request->all()` directly, never
 *    through an `EloquentFilter`. The app-wide camelCase convention does not
 *    hold: sending `tenantId` is **silently ignored** and returns a full
 *    unfiltered cross-tenant result with a 200. The URL keeps the dashboard's
 *    `tenantId`; the conversion happens only here, exactly as
 *    `InvoicesApiService.sequenceIntegrity()` does. `query-params.util.ts` is
 *    left alone.
 * 2. **No validation exists on any of the three endpoints.** No FormRequest, no
 *    `validate()`. A bad `tenant_id` or `status` is not a 422 — it is a **200
 *    with empty data**, indistinguishable from "no rows". Both are therefore
 *    validated client-side below and dropped rather than sent when invalid.
 *
 * `X-Tenant-ID` is never set: that header belongs to the vendor portal and the
 * guest storefront.
 */
@Injectable({ providedIn: 'root' })
export class LoyaltyApiService {
  private readonly api = inject(ApiClient);

  /**
   * `GET /loyalty/overview` — the cross-tenant points-liability aggregate.
   *
   * **Sends no query parameters, by design.** `platformOverview(array $filters
   * = [])` accepts the array and never reads it: `?tenant_id=4` returns every
   * tenant with a 200. A filter here would silently do nothing, so none is
   * offered and none is sent (Constraint 7).
   *
   * `data` is a flat `{tenants: […]}` object with no pagination envelope of any
   * kind, so `ApiClient.normalizeData` passes it through untouched and it must
   * never be treated as `Paginated<T>`.
   */
  overview(): Observable<LoyaltyPlatformOverview | undefined> {
    return this.api.get<LoyaltyPlatformOverview>('loyalty/overview');
  }

  /**
   * `GET /loyalty/reconciliation` — **a heavy, side-effecting write disguised
   * as a GET (Constraint 4).** It chunks every loyalty account of every matched
   * tenant, runs three aggregate queries per account, and then either
   * creates/updates a `loyalty_risk_alerts` row or flips existing
   * OPEN/INVESTIGATING alerts to RESOLVED with a `resolved_at` stamp. Omitting
   * `tenant_id` repeats that for **every tenant that owns a loyalty program**.
   *
   * Consequences enforced across this feature, not just documented:
   *
   * - It is called **only** from an explicit user action behind a
   *   `ConfirmDialog`. Never on route activation, never on an interval, never
   *   as a prefetch, never as a retry-on-error.
   * - It is **not cacheable**. There is deliberately no `shareReplay`, no
   *   memoisation, no reference-data cache entry and no auto-retry operator in
   *   this method — a replayed subscription would re-run the whole job and can
   *   resolve alerts a human was mid-investigation on.
   * - It is fully synchronous with no job/polling variant, so the caller uses a
   *   long-running indeterminate treatment and imposes no client timeout
   *   shorter than the server's.
   *
   * @param tenantId narrows the run to one tenant; `undefined` runs every one.
   */
  reconciliation(tenantId?: number): Observable<LoyaltyPlatformReconciliation | undefined> {
    return this.api.get<LoyaltyPlatformReconciliation>('loyalty/reconciliation', {
      // `(int) $tenantId` server-side: a non-numeric value becomes 0, matches
      // no tenant and yields an empty `results` with a 200. Validated here so
      // that never happens silently.
      params: toQueryParams({ tenant_id: positiveIntegerQueryValue(tenantId) }),
    });
  }

  /**
   * `GET /loyalty/risk-alerts` — the only paginated endpoint on this surface,
   * and it uses the `items` outlier shape with an **incomplete** pagination
   * block: `{current_page, last_page, total}`, missing `per_page`, `from` and
   * `to`. `ApiClient` normalizes `items[]` and tolerates the missing fields,
   * falling `per_page` back to the row count — which is short on the last page
   * and would make the pager's size selector jump. `withRequestedPageSize`
   * restores the size actually requested.
   */
  riskAlerts(
    query: LoyaltyRiskAlertListQuery = {},
  ): Observable<Paginated<LoyaltyRiskAlert> | undefined> {
    const perPage = clampLoyaltyPageSize(query.per_page);
    const params: Record<string, QueryParamValue> = {
      page: query.page ?? 1,
      per_page: perPage,
      // snake_case only — `tenantId` is silently ignored by the backend.
      tenant_id: positiveIntegerQueryValue(query.tenantId),
      status: normalizeStatus(query.status),
    };

    return this.api
      .get<Paginated<LoyaltyRiskAlert>>('loyalty/risk-alerts', { params: toQueryParams(params) })
      .pipe(map((page) => withRequestedPageSize(page, perPage)));
  }
}

/**
 * A `status` outside 1–4 is accepted by the backend and simply matches nothing,
 * producing an empty screen that looks like "no alerts". Dropping it here keeps
 * a corrupted URL from silently hiding the whole queue.
 */
function normalizeStatus(value: unknown): LoyaltyRiskAlertStatus | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return isLoyaltyRiskAlertStatus(parsed) ? parsed : undefined;
}
