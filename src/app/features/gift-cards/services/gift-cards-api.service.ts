import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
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
 * **No request options are passed on any call.** The controller methods take no
 * request object at all, so there is no filter, no pagination, no sort and no
 * tenant scope to send — omitting the options argument makes it structurally
 * impossible for a query param (or an `X-Tenant-ID` header, which never belongs
 * on this guard) to leak onto the wire.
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
   */
  reconciliation(): Observable<GiftCardReconciliationRow[] | undefined> {
    return this.api.get<GiftCardReconciliationRow[]>('gift-card-reconciliation');
  }

  /** `gift-cards.security-monitor` — two numbers, not a list of alert records. */
  securityAlerts(): Observable<GiftCardSecurityAlerts | undefined> {
    return this.api.get<GiftCardSecurityAlerts>('gift-card-security-alerts');
  }
}
