import { Injectable, signal, inject } from '@angular/core';
import { Observable, catchError, map, shareReplay, take, tap, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';

/**
 * Session-scoped currency id → display name projection, for resources whose
 * rows expose only `currency_id` (orders being the first). Mirrors
 * {@link TenantLookup}: one shared `GET /currencies/list-dropdown` request per
 * bearer session, reused until the session changes.
 *
 * `CurrencyDropdownResource` emits `{id, name}` from the translated display
 * name; `code` and `symbol` are selected by the controller but not serialized,
 * so a name is the most this endpoint can give. `nameFor` returns `undefined`
 * for a miss **and** for a blank name, so callers fall back to `#id` rather
 * than rendering an empty cell.
 */
@Injectable({ providedIn: 'root' })
export class CurrencyLookup {
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly session = inject(SessionStore);

  private readonly entries = new Map<number, DropdownOption>();
  private readonly revisionSignal = signal(0);
  private request$?: Observable<void>;
  private sessionToken?: string;

  nameFor(id: number | null | undefined): string | undefined {
    if (typeof id !== 'number') {
      return undefined;
    }
    this.ensureLoaded();
    this.revisionSignal();
    return this.entries.get(id)?.name?.trim() || undefined;
  }

  /**
   * "Name (ID)" for list columns and detail facts — id included because
   * currencies are quoted by code, not name. `undefined` on a miss.
   */
  nameWithIdFor(id: number | null | undefined): string | undefined {
    const name = this.nameFor(id);
    return name ? `${name} (${id as number})` : undefined;
  }

  private ensureLoaded(): void {
    const token = this.session.credential()?.token;
    if (token !== this.sessionToken) {
      this.sessionToken = token;
      this.entries.clear();
      this.request$ = undefined;
      // No `revisionSignal` bump here — see the same note in `TenantLookup`.
      // `nameFor` is called from templates, so the first call after a sign-in
      // runs inside the render pass, and a signal write there throws NG0600.
      // The replacement request's `tap` bumps asynchronously instead.
    }

    this.request$ ??= this.currenciesApi.listDropdown().pipe(
      tap((page) => {
        this.entries.clear();
        page?.items.forEach((entry) => this.entries.set(entry.id, entry));
        // The bump must never run synchronously inside a render pass: a
        // completed-in-memory source (specs, a cached observable) emits
        // while `nameFor` is still in the template pass, and a signal
        // write there throws NG0600 — which then reset the request and
        // refetched the dropdown on every render. HTTP is naturally
        // async; the microtask keeps that guarantee for every source.
        queueMicrotask(() => this.revisionSignal.update((value) => value + 1));
      }),
      map(() => undefined),
      catchError((error: unknown) => {
        this.request$ = undefined;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    // Dropdown HTTP observables emit once; make that finite lifecycle explicit.
    this.request$.pipe(take(1)).subscribe({ error: () => undefined });
  }
}
