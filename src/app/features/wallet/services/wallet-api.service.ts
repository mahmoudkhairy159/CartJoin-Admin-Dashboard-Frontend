import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  WalletAccountLifecycleResponse,
  WalletAccountLifecycleResult,
  WalletAccountStatusPayload,
  WalletCaseShowResponse,
  WalletInsightsQuery,
  WalletOverviewQuery,
  WalletPlatformInsights,
  WalletPlatformOverview,
  WalletReconciliationCaseRow,
} from '@domain/models/wallet.model';
import { withRequestedPageSize } from '@shared/utils/list-query';
import { WalletCaseListQuery } from '../models/wallet-case-filters.model';
import { clampWalletCasePageSize, walletCaseListParams } from './wallet-case-query.util';

/**
 * Write-request options. Only the `HttpContext` is exposed, because the one
 * thing a caller legitimately varies is `SKIP_FORBIDDEN_TOAST` — a dialog
 * renders its own 403 inline (`formWriteOptions()`), so the interceptor's
 * global toast would be a duplicate.
 */
export interface WalletWriteOptions {
  context?: HttpContext;
}

/**
 * The whole platform-admin Wallet surface — `Modules/Wallet/routes/admin-api.php`:
 *
 * ```php
 * Route::prefix('wallet')->group(function () {
 *   Route::get ('overview',                        'overview')  ->middleware('permission:wallet.overview.show');
 *   Route::get ('overview/insights',               'insights')  ->middleware('permission:wallet.overview.show');
 *   Route::get ('reconciliation-cases',            'cases')     ->middleware('permission:wallet.reconciliation.show');
 *   Route::get ('reconciliation-cases/{case}',     'showCase')  ->whereUuid('case')   ->middleware('permission:wallet.reconciliation.show');
 *   Route::post('accounts/{account}/freeze',       'freeze')    ->whereUuid('account')->middleware('permission:wallet.accounts.compliance-freeze');
 *   Route::post('accounts/{account}/unfreeze',     'unfreeze')  ->whereUuid('account')->middleware('permission:wallet.accounts.compliance-unfreeze');
 * });
 * ```
 *
 * **This service composes `ApiClient` rather than extending `CrudApiService`,
 * deliberately.** `CrudApiService<T>` models a REST resource — `list`, `show`,
 * `create`, `update`, `destroy` over one collection path with a numeric id.
 * None of that fits here: there is no wallet-account or case *resource* to
 * create, update or delete; the two write routes are named compliance
 * transitions on a **different** path (`accounts/{uuid}/…`) from the only
 * paginated path (`reconciliation-cases`); ids are **UUIDs**, not ints; and
 * `overview` is a flat aggregate with no collection semantics at all.
 * Inheriting would hand every caller five mutators that map to no endpoint —
 * the exact failure mode `payments.md` warns about, but worse, because here the
 * base path itself would be a lie. Composition keeps the five methods below
 * exactly congruent with the five routes.
 *
 * No method sets `X-Tenant-ID` — that header belongs to the vendor portal and
 * the guest storefront. `tenant_id` travels in the query (overview) or the
 * request body (freeze/unfreeze), which is legitimate on this central surface.
 */
@Injectable({ providedIn: 'root' })
export class WalletApiService {
  private readonly api = inject(ApiClient);

  /**
   * `GET /wallet/overview` — `wallet.overview.show`.
   *
   * Params are **snake_case** (`tenant_id`, `currency_id`): the controller
   * reads them with `$request->only([...])` and `platformOverview()` consumes
   * them directly, so the camelCase convention every `EloquentFilter` list uses
   * does not apply. Callers keep the dashboard-wide camelCase in the URL and
   * translate here, at the wire edge — the same split
   * `InvoicesApiService.sequenceIntegrity()` uses.
   *
   * Returns a flat object; there is nothing to paginate.
   */
  overview(query: WalletOverviewQuery = {}): Observable<WalletPlatformOverview | undefined> {
    return this.api.get<WalletPlatformOverview>('wallet/overview', {
      params: toQueryParams({
        tenant_id: query.tenant_id,
        currency_id: query.currency_id,
      }),
    });
  }

  /**
   * `GET /wallet/overview/insights` — also `wallet.overview.show`.
   *
   * The breakdown behind `overview`'s flat totals: per-currency liability,
   * the full account-status split, daily ledger volume, hold pressure, the
   * largest balances and the live-case shape. Same snake_case wire convention
   * and the same flat (non-paginated) envelope as `overview`, plus two window
   * params the controller validates — `days` 7..90 and `limit` 3..10.
   *
   * Kept a **separate call** rather than folded into `overview()`: both are on
   * the same grant, but one request per aggregate means a slow or failing
   * insights query costs one tile instead of the whole screen.
   */
  insights(query: WalletInsightsQuery = {}): Observable<WalletPlatformInsights | undefined> {
    return this.api.get<WalletPlatformInsights>('wallet/overview/insights', {
      params: toQueryParams({
        tenant_id: query.tenant_id,
        currency_id: query.currency_id,
        days: query.days,
        limit: query.limit,
      }),
    });
  }

  /**
   * `GET /wallet/reconciliation-cases` — `wallet.reconciliation.show`.
   *
   * The endpoint answers `{ items: [...], pagination: { current_page,
   * last_page, total } }` — an `items` envelope with **no `per_page`**, no
   * `from` and no `to`. `ApiClient` normalizes that (falling back to the row
   * count for `per_page`), and `withRequestedPageSize` then restores the size
   * actually requested so the pager's page-size selector does not jump to `7`
   * on a short last page.
   */
  listCases(
    query: WalletCaseListQuery = {},
  ): Observable<Paginated<WalletReconciliationCaseRow> | undefined> {
    const perPage = clampWalletCasePageSize(query.per_page);

    return this.api
      .get<Paginated<WalletReconciliationCaseRow>>('wallet/reconciliation-cases', {
        params: toQueryParams(walletCaseListParams(query)),
      })
      .pipe(map((page) => withRequestedPageSize(page, perPage)));
  }

  /**
   * `GET /wallet/reconciliation-cases/{case}` — `wallet.reconciliation.show`.
   *
   * `{case}` is constrained `whereUuid`, so a non-UUID never reaches the
   * controller and Laravel answers 404; an unknown UUID raises
   * `WalletNotFoundException` → 404 `wallet-not-found`. Both mean "no such
   * case": render the not-found state, never a sign-out (hard rule 3).
   *
   * The payload is `{ case: { …raw row } }`; the wrapper is unwrapped here so
   * no component has to know about it.
   */
  showCase(caseId: string): Observable<WalletReconciliationCaseRow | undefined> {
    return this.api
      .get<WalletCaseShowResponse>(
        `wallet/reconciliation-cases/${encodeURIComponent(caseId)}`,
      )
      .pipe(map((response) => response?.case ?? undefined));
  }

  /**
   * `POST /wallet/accounts/{account}/freeze` —
   * `wallet.accounts.compliance-freeze`. `{account}` is the account's **UUID
   * `public_id`**, and it is only half of the identity: the repository resolves
   * `public_id` *within* the body's `tenant_id`, so a mismatched pair is a
   * **404**. Allowed only from `ACTIVE`; anything else raises
   * `WalletStateConflictException` → **409** `wallet-state-conflict`.
   */
  freeze(
    accountPublicId: string,
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletAccountLifecycleResult | undefined> {
    return this.lifecycle(accountPublicId, 'freeze', payload, options);
  }

  /**
   * `POST /wallet/accounts/{account}/unfreeze` —
   * `wallet.accounts.compliance-unfreeze`. Allowed only from `FROZEN`; else
   * **409**. Same body, same tenant-scoped resolution, same 404 semantics.
   */
  unfreeze(
    accountPublicId: string,
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletAccountLifecycleResult | undefined> {
    return this.lifecycle(accountPublicId, 'unfreeze', payload, options);
  }

  /**
   * Both transitions share `WalletAccountStatusRequest`, so they share one
   * body builder. Keys are **snake_case** — they are validation rule names, and
   * a camelCase `reasonCode` would come back as a 422 on `reason_code`.
   * `note` is omitted rather than sent as `null` when blank: the rule is
   * `nullable`, and an absent key keeps the audit record's note column clean.
   */
  private lifecycle(
    accountPublicId: string,
    action: 'freeze' | 'unfreeze',
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions,
  ): Observable<WalletAccountLifecycleResult | undefined> {
    const body: WalletAccountStatusPayload = {
      tenant_id: payload.tenant_id,
      reason_code: payload.reason_code,
    };
    const note = payload.note?.trim();
    if (note) {
      body.note = note;
    }

    return this.api
      .post<WalletAccountLifecycleResponse>(
        `wallet/accounts/${encodeURIComponent(accountPublicId)}/${action}`,
        body,
        options.context ? { context: options.context } : {},
      )
      .pipe(map((response) => response?.account ?? undefined));
  }
}
