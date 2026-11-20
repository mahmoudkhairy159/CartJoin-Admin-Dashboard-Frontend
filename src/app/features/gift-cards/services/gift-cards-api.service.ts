import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Pagination } from '@core/models/paginated.model';
import {
  GiftCardLiabilityRow,
  GiftCardReconciliationRow,
  GiftCardSecurityAlerts,
} from '@domain/models/gift-card.model';

export interface GiftCardOverviewPage {
  rows: GiftCardLiabilityRow[];
  pagination: Pagination;
  summary: { cards: number; tenants: number; currencies: number };
}

@Injectable({ providedIn: 'root' })
export class GiftCardsApiService {
  private readonly api = inject(ApiClient);

  /** `gift-cards.show` — per tenant/currency outstanding liability. */
  overview(
    page: number,
    perPage: number,
    tenantId?: number,
  ): Observable<GiftCardOverviewPage | undefined> {
    return this.api.get<GiftCardOverviewPage>('gift-card-overview', {
      params: toQueryParams({ page, per_page: perPage, tenantId }),
    });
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
