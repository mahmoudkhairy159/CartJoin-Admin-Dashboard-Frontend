import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import {
  Commission,
  CommissionAdjustment,
  CommissionAdjustmentCreatePayload,
  CommissionReportsQuery,
  CommissionReportsResponse,
} from '@domain/models/commission.model';
import {
  CommissionAdjustmentListQuery,
  CommissionListQuery,
} from '../models/commission-filters.model';
import {
  commissionAdjustmentListParams,
  commissionListParams,
  commissionReportsParams,
} from './commission-query.util';
import { adjustmentIdempotencyKey } from '../pages/commission-adjustment-form/commission-adjustment-payload';

/** `POST /commission-adjustments` is issued from a form, so it carries a context. */
export interface CommissionWriteOptions {
  context?: HttpContext;
}

/** The adjustment resource lives at its own root path, not under `commissions/`. */
const ADJUSTMENTS_PATH = 'commission-adjustments';
const REPORTS_PATH = 'commissions/reports';

/**
 * `Modules/Commission/routes/admin-api.php:21-28` — five routes, verified
 * verbatim:
 *
 * ```php
 * Route::get ('commissions',            'index');
 * Route::get ('commissions/reports',    'reports');                       // before {commission}
 * Route::get ('commissions/{commission}','show')->whereNumber('commission');
 * Route::get ('commission-adjustments', 'index');
 * Route::post('commission-adjustments', 'store');
 * ```
 *
 * There is **no** update, delete, export, import or `list-dropdown` anywhere on
 * this surface, so the inherited `CrudApiService` mutators
 * (`update`/`destroy`/`startExport`/…) must never be called from this feature —
 * only `list()`/`show()` map to real endpoints. `create()` is overridden away
 * from the base path: the adjustment write posts to a **different resource**.
 *
 * Both ledgers return the `meta` pagination block rather than `pagination`
 * (Constraint 1); `ApiClient` normalizes `pagination ?? meta` centrally, so
 * nothing extra is needed here — the service spec pins that behaviour.
 *
 * `X-Tenant-ID` is never set. Cross-tenant scoping is the `tenantId` query
 * filter (ledgers) and the `tenant_id` body field (adjustment write), both
 * legitimate on the platform-admin surface (CLAUDE.md hard rule 1).
 */
@Injectable({ providedIn: 'root' })
export class CommissionsApiService extends CrudApiService<Commission, number, Commission> {
  constructor(api: ApiClient) {
    super(api, 'commissions');
  }

  /** `GET /commissions` — cross-tenant ledger. No `search`, no sort params. */
  listRecords(query: CommissionListQuery = {}): Observable<Paginated<Commission> | undefined> {
    return this.list(commissionListParams(query));
  }

  /** `GET /commission-adjustments` — separate resource, same `meta` envelope. */
  listAdjustments(
    query: CommissionAdjustmentListQuery = {},
  ): Observable<Paginated<CommissionAdjustment> | undefined> {
    return this.api.get<Paginated<CommissionAdjustment>>(ADJUSTMENTS_PATH, {
      params: toQueryParams(commissionAdjustmentListParams(query)),
    });
  }

  /**
   * `POST /commission-adjustments` → **201 with the full created object**
   * — or **200 with the original row** when `metadata.idempotency_key` was
   * already recorded for the tenant (COMM-OPEN-1 closed 2026-09-10)
   * (`CommissionAdjustmentResource`), not the message-only convention used by
   * admins/roles. Callers read the returned row rather than echoing the form:
   * when `order_item_commission_id` is supplied the action overwrites the
   * submitted `order_id`/`order_item_id` with the linked commission's own
   * (Constraint 13).
   *
   * `amount` is passed through untouched as the string the operator typed —
   * routing it through a `number` is exactly what Constraint 14 forbids.
   */
  createAdjustment(
    payload: CommissionAdjustmentCreatePayload,
    options: CommissionWriteOptions = {},
  ): Observable<CommissionAdjustment | undefined> {
    return this.api.post<CommissionAdjustment>(ADJUSTMENTS_PATH, payload, options);
  }

  /**
   * Answers "did that submission actually land?" after an **ambiguous** failure
   * — a network drop, a timeout, or a 5xx — where the write may or may not have
   * committed (Constraint 11: the endpoint has no idempotency, so a blind retry
   * risks a second real money movement).
   *
   * There is no server-side lookup by metadata: `CommissionAdjustmentFilter`
   * searches `reason` and the tenant's name/code, not the JSON blob. So this
   * narrows server-side on the scope the operator just used — tenant, vendor,
   * type, and the exact amount as a degenerate `amountRange` — then matches the
   * client-generated key over that page. Ordering is a fixed `created_at DESC`,
   * so the row we are looking for is at the front if it exists.
   *
   * **This scans one page only** (`per_page` rows). A submission that has been
   * pushed past the first page by concurrent writes reports `undefined`, which
   * the caller must present as "could not determine", never as "it did not
   * happen". `backend-patches/finance-write-safety.patch` removes the need for
   * any of this.
   */
  findAdjustmentByIdempotencyKey(
    key: string,
    scope: Pick<CommissionAdjustmentListQuery, 'tenantId' | 'vendorId' | 'type'> & {
      amount?: string;
    },
    perPage = 50,
  ): Observable<CommissionAdjustment | undefined> {
    return this.listAdjustments({
      tenantId: scope.tenantId,
      vendorId: scope.vendorId,
      type: scope.type,
      ...(scope.amount ? { amountRange: [scope.amount, scope.amount] as const } : {}),
      page: 1,
      per_page: perPage,
    }).pipe(
      map((page) => page?.items.find((row) => adjustmentIdempotencyKey(row.metadata) === key)),
    );
  }

  /**
   * `GET /commissions/reports` — a **flat aggregate object**, never a
   * `Paginated<T>`: no `meta`, no `per_page`, and no way to page any of the four
   * sections (Constraint 6).
   *
   * Without a `tenant_id` the endpoint answers 200 with a different body and a
   * hardcoded English sentence (Constraint 2). Rather than let a caller trip
   * over that, the request is **refused client-side**: an absent or non-positive
   * tenant id errors without ever reaching the network, so "pick a tenant" stays
   * a UI state instead of a wasted round trip whose payload must be sniffed.
   */
  reports(query: CommissionReportsQuery): Observable<CommissionReportsResponse | undefined> {
    if (!Number.isInteger(query.tenant_id) || query.tenant_id < 1) {
      return throwError(
        () =>
          ({
            statusCode: 422,
            message: 'commissions.reports.tenantRequired',
          }) satisfies ApiError,
      );
    }

    return this.api.get<CommissionReportsResponse>(REPORTS_PATH, {
      params: toQueryParams(commissionReportsParams(query)),
    });
  }
}
