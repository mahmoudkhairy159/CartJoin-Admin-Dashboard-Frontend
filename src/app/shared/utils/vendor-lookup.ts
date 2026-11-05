import { Injectable, signal, inject } from '@angular/core';
import { Observable, catchError, map, shareReplay, take, tap, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';

/**
 * Session-scoped vendor id → display name projection for resources whose rows
 * expose only `vendor_id` (settlements being the first — SET-OPEN-2). Mirrors
 * {@link TenantLookup}: one shared `GET /vendors/list-dropdown` request per
 * bearer session, reused until the session changes.
 */
@Injectable({ providedIn: 'root' })
export class VendorLookup {
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly session = inject(SessionStore);

  private readonly entries = new Map<number, DropdownOption>();
  private readonly revisionSignal = signal(0);
  private request$?: Observable<void>;
  private sessionToken?: string;

  nameFor(id: number): string | undefined {
    this.ensureLoaded();
    this.revisionSignal();
    return this.entries.get(id)?.name;
  }

  /**
   * "Name (ID)" — the readable-plus-quotable form for list columns and detail
   * facts. `undefined` on a miss so callers keep their `#id` fallback.
   */
  nameWithIdFor(id: number): string | undefined {
    const name = this.nameFor(id);
    return name ? `${name} (${id})` : undefined;
  }

  private ensureLoaded(): void {
    const token = this.session.credential()?.token;
    if (token !== this.sessionToken) {
      this.sessionToken = token;
      this.entries.clear();
      this.request$ = undefined;
      // No `revisionSignal` bump here — same reasoning as TenantLookup: the
      // first post-sign-in call happens inside a render pass, and the
      // replacement request's `tap` bumps asynchronously instead.
    }

    this.request$ ??= this.vendorsApi.listDropdown().pipe(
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
