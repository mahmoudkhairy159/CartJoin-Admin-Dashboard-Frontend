import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, switchMap, tap } from 'rxjs';

import { toQueryParams } from '@core/api/query-params.util';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { SessionStore } from '@core/auth/session.store';
import { Paginated } from '@core/models/paginated.model';
import { PreferenceStorage } from '@core/preferences/preference.storage';
import { Payout, PayoutHoldPayload } from '@domain/models/payout.model';
import { PayoutListQuery } from '../models/payout-filters.model';
import { payoutListParams } from './settlement-query.util';

/**
 * Lets the hold dialog pass `formWriteOptions()` so a 403 renders inline next
 * to its submit button instead of being toasted twice by the interceptor. A
 * 403 stays a permission error either way — it never ends the session.
 */
export interface PayoutHistoryEvent {
  id: number;
  event_type: number;
  event_type_label: string;
  occurred_at: string;
  recorded_at: string;
  actor_id: number | null;
  reason: string | null;
}

export interface PayoutWriteOptions {
  context?: HttpContext;
  revision?: string | null;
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
  private readonly session = inject(SessionStore);
  private readonly preferences = inject(PreferenceStorage);

  constructor() {
    const api = inject(ApiClient);

    super(api, 'payouts');
  }

  history(
    id: number,
    page: number,
    perPage: number,
  ): Observable<Paginated<PayoutHistoryEvent> | undefined> {
    return this.api.get<Paginated<PayoutHistoryEvent>>(`${this.resourcePath}/${id}/events`, {
      params: toQueryParams({ page, per_page: perPage }),
    });
  }

  listRecords(query: PayoutListQuery = {}): Observable<Paginated<Payout> | undefined> {
    return this.list(payoutListParams(query));
  }

  /**
   * `POST /payouts/{payout}/hold` with `{ reason }` — required, 3–2000 chars
   * Outstanding transfers can be held, and a platform hold can take precedence
   * over a tenant hold.
   */
  hold(
    id: number,
    payload: PayoutHoldPayload,
    options: PayoutWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'hold', { reason: payload.reason.trim() }, options);
  }

  /**
   * Release an unstarted hold to pending. An in-flight hold releases to
   * outcome unknown and must go through evidence review.
   */
  release(id: number, options: PayoutWriteOptions = {}): Observable<Payout | undefined> {
    return this.transition(id, 'release', undefined, options);
  }

  private transition(
    id: number,
    action: 'hold' | 'release',
    payload: PayoutHoldPayload | undefined,
    options: PayoutWriteOptions,
  ): Observable<Payout | undefined> {
    return defer(async () => {
      const actor = this.session.admin()?.id ?? this.session.credential()?.sessionId;
      const intent = JSON.stringify([actor, id, action, options.revision, payload]);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(intent));
      const hash = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');

      // The browser keeps only the intent digest and key. The reason stays in
      // the request body and is never persisted as local application data.
      const storageKey = `payout-action.${hash}`;
      const key = this.preferences.read<string | null>(storageKey, null) ?? crypto.randomUUID();
      this.preferences.write(storageKey, key);
      return { storageKey, key };
    }).pipe(
      switchMap(({ storageKey, key }) =>
        this.api
          .post<Payout>(`${this.resourcePath}/${id}/${action}`, payload, {
            context: options.context,
            headers: { 'Idempotency-Key': key },
          })
          .pipe(tap(() => this.preferences.remove(storageKey))),
      ),
    );
  }
}
