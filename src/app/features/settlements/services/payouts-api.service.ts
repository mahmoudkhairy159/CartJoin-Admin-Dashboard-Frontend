import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Payout, PayoutHoldPayload } from '@domain/models/payout.model';
import { PayoutListQuery } from '../models/payout-filters.model';
import { payoutListParams } from './settlement-query.util';

/**
 * Lets the hold dialog pass `formWriteOptions()` so a 403 renders inline next
 * to its submit button instead of being toasted twice by the interceptor. A
 * 403 stays a permission error either way — it never ends the session.
 */
export interface PayoutWriteOptions {
  context?: HttpContext;
}

/**
 * `Modules/SettlementPayout/routes/admin-api.php` — three payout routes:
 *
 * ```php
 * Route::get ('payouts',                   'index')   // permission:payouts.reconcile
 * Route::post('payouts/{payout}/hold',     'hold')    // permission:payouts.hold
 * Route::post('payouts/{payout}/release',  'release') // permission:payouts.hold
 * ```
 *
 * There is **no** show route, no create/update/destroy, and no export, so the
 * inherited `CrudApiService` mutators must never be called; the two POSTs are
 * composed onto `ApiClient` here because they are custom transitions, not CRUD.
 *
 * Both transitions resolve the payout with `findAny()` — **unscoped and
 * cross-tenant**. An unknown id is a `404`; an illegal transition
 * (`InvalidPayoutTransitionException`) is a **409**. Neither is a session
 * error: callers toast and refresh the row, never log out.
 */
@Injectable({ providedIn: 'root' })
export class PayoutsApiService extends CrudApiService<Payout> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'payouts');
  }

  listRecords(query: PayoutListQuery = {}): Observable<Paginated<Payout> | undefined> {
    return this.list(payoutListParams(query));
  }

  /**
   * `POST /payouts/{payout}/hold` with `{ reason }` — required, 3–2000 chars
   * (`Admin\Payout\HoldPayoutRequest`). Legal only from `pending` or
   * `processing`; anything else answers 409.
   */
  hold(
    id: number,
    payload: PayoutHoldPayload,
    options: PayoutWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.api.post<Payout>(
      `${this.resourcePath}/${id}/hold`,
      { reason: payload.reason },
      options,
    );
  }

  /**
   * `POST /payouts/{payout}/release` — **no body**. The controller takes no
   * FormRequest and reads nothing from the request, so sending one would be
   * inventing a payload. Legal only from `held`; anything else answers 409.
   */
  release(id: number): Observable<Payout | undefined> {
    return this.api.post<Payout>(`${this.resourcePath}/${id}/release`);
  }
}
