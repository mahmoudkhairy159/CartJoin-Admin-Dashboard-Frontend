import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import {
  GiftCardLiabilityRow,
  GiftCardReconciliationRow,
  GiftCardSecurityAlerts,
} from '@domain/models/gift-card.model';

/**
 * `Modules/GiftCard/routes/admin-api.php` — three GETs, nothing else:
 *
 * ```php
 * Route::get('gift-card-overview',        [GiftCardController::class, 'overview']);
 * Route::get('gift-card-reconciliation',  [GiftCardController::class, 'reconciliation']);
 * Route::get('gift-card-security-alerts', [GiftCardController::class, 'securityAlerts']);
 * ```
 *
 * **Why this composes `ApiClient` instead of extending `CrudApiService<T>`:**
 * these are three sibling report paths, not a resource collection. There is no
 * `gift-cards` base path, no `{id}` member route, no create/update/destroy, no
 * `list-dropdown` and no export — so `CrudApiService` would contribute a
 * `resourcePath` that matches nothing and a set of mutators that must never be
 * called. Composing the client directly keeps the surface to exactly what the
 * backend exposes. Components still never touch `HttpClient`; they go through
 * this service (CLAUDE.md hard rule 9).
 *
 * **The only query parameter on this surface is reconciliation's optional
 * `tenantId`.** `overview()` and `securityAlerts()` still take no request
 * options at all, so no filter, pagination, sort or `X-Tenant-ID` header (which
 * never belongs on this guard) can leak onto the wire from those calls.
 * `reconciliation(tenantId)` funnels its single optional argument through
 * `toQueryParams`, which drops `undefined` — the unscoped call stays
 * parameter-free.
 *
 * All three responses are **bare** arrays/objects: `successResponse()` wraps
 * them in the standard envelope, and `ApiClient.normalizeData` passes a
 * non-paginated `data` through untouched, so no `Paginated<T>` is involved.
 */
@Injectable({ providedIn: 'root' })
export class GiftCardsApiService {
  private readonly api = inject(ApiClient);

  /** `gift-cards.show` — per tenant/currency outstanding liability. */
  overview(): Observable<GiftCardLiabilityRow[] | undefined> {
    return this.api.get<GiftCardLiabilityRow[]>('gift-card-overview');
  }

  /**
   * `gift-cards.reconcile` — one row per card whose ledger disagrees with its
   * cached balance or its order allocations. `forTenant()` filters
   * `differences !== []` server-side, so a clean card is not returned.
   *
   * `tenantId` narrows the report to a single tenant server-side; omitting it
   * (or passing `undefined`) requests the cross-tenant report unchanged —
   * `toQueryParams` drops the key so no empty `?tenantId=` travels.
   */
  reconciliation(tenantId?: number): Observable<GiftCardReconciliationRow[] | undefined> {
    return this.api.get<GiftCardReconciliationRow[]>('gift-card-reconciliation', {
      params: toQueryParams({ tenantId }),
    });
  }

  /** `gift-cards.security-monitor` — two numbers, not a list of alert records. */
  securityAlerts(): Observable<GiftCardSecurityAlerts | undefined> {
    return this.api.get<GiftCardSecurityAlerts>('gift-card-security-alerts');
  }
}
