import { Injectable, signal, inject } from '@angular/core';
import { Observable, catchError, map, shareReplay, take, tap, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';

/**
 * Session-scoped tenant id projection for cross-tenant resources whose rows
 * expose only `tenant_id`. The first lookup starts one shared dropdown request;
 * subsequent calls reuse the completed projection until the bearer session
 * changes.
 */
@Injectable({ providedIn: 'root' })
export class TenantLookup {
  private readonly tenantsApi = inject(TenantsApiService);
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

  imageFor(id: number): string | undefined {
    this.ensureLoaded();
    this.revisionSignal();
    return this.entries.get(id)?.image_url ?? undefined;
  }

  private ensureLoaded(): void {
    const token = this.session.credential()?.token;
    if (token !== this.sessionToken) {
      this.sessionToken = token;
      this.entries.clear();
      this.request$ = undefined;
      // Deliberately no `revisionSignal` bump here. `nameFor`/`imageFor` are
      // called from templates, and the first call after a sign-in lands inside
      // the render pass — writing a signal there throws NG0600 ("Writing to
      // signals is not allowed while Angular renders the template").
      //
      // The bump is unnecessary anyway: the map has just been emptied, so this
      // very call already returns `undefined`, and the replacement request's
      // `tap` below bumps once the new page arrives — asynchronously, outside
      // any render pass. That is what re-renders the resolved names.
    }

    this.request$ ??= this.tenantsApi.listDropdown().pipe(
      tap((page) => {
        this.entries.clear();
        page?.items.forEach((entry) => this.entries.set(entry.id, entry));
        // The bump must never run synchronously inside a render pass: a
        // completed-in-memory source (specs, a cached observable) emits while
        // `nameFor` is still in the template pass, and a signal write there
        // throws NG0600 — whose catchError reset then refetched the dropdown
        // on every render. HTTP is naturally async; the microtask keeps that
        // guarantee for every source.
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
