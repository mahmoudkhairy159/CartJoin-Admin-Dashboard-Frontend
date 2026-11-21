import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { EMPTY, Observable, Subject, catchError, merge, of, startWith, switchMap, tap } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { ApiError } from '@core/models/api-error.model';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';

/**
 * The route-parameter-driven load scaffold every detail screen used to repeat:
 * resolve the numeric id, fetch, and own the status machine.
 *
 * Semantics (unchanged from the extracted per-page implementations):
 * - missing/invalid route id → `not-found`;
 * - successful fetch of a falsy payload → `not-found` (defensive: the API
 *   envelope unwraps to `undefined` for empty data);
 * - 404 → `not-found`;
 * - any other failure → `error` on first load, but only the inline message on
 *   a refresh (stale content stays visible);
 * - id change resets to `loading`; same id reload runs as `refreshing`;
 * - `reload()` or a language change refetches the current id.
 *
 * Exposes readonly signals plus `reload()`, so a page aliases them into its
 * public surface (`readonly status = detail.status;`) and templates keep
 * calling `status()`, `record()`, `refreshing()`, `errorMessage()`.
 *
 * Must be called from an injection context (a component field initializer or
 * constructor).
 */
export function createDetailPage<T extends { id: number }>(options: {
  route: ActivatedRoute;
  /** Fetches the record; a falsy result renders the not-found state. */
  fetch: (id: number) => Observable<T | undefined>;
  /** Route parameter holding the numeric id; defaults to `'id'`. */
  paramName?: string;
  /**
   * Status codes that render the not-found state instead of the error state
   * (default `[404]`). Some backend modules answer "vanished record" with 500
   * or 400 rather than 404; pass e.g. `[404, 500]`.
   */
  notFoundOn?: readonly number[];
  /**
   * A failed refresh replaces the visible record with the error state instead
   * of keeping stale content (default `false`). Pass `true` only to preserve a
   * screen's pre-controller behavior.
   */
  errorReplacesContent?: boolean;
}): {
  readonly status: () => PageStatus;
  readonly refreshing: () => boolean;
  readonly errorMessage: () => string;
  readonly errorStatus: () => number | null;
  readonly record: () => T | null;
  reload: () => void;
  /** Forces the not-found state, e.g. after a mutation 404s on a stale record. */
  markNotFound: () => void;
} {
  const { route, fetch } = options;
  const paramName = options.paramName ?? 'id';
  const notFoundOn = options.notFoundOn ?? [404];
  const errorReplacesContent = options.errorReplacesContent ?? false;
  const status = signal<PageStatus>('loading');
  const refreshing = signal(false);
  const errorMessage = signal('errors.generic');
  const errorStatus = signal<number | null>(null);
  const record = signal<T | null>(null);
  const reloadRequest = new Subject<void>();
  const destroyRef = inject(DestroyRef);
  /**
   * Bumped by `markNotFound()` so a load already in flight (started before the
   * forced state) cannot overwrite it when its response finally lands.
   */
  let generation = 0;

  function load(id: number) {
    errorStatus.set(null);
    const gen = generation;
    const isRefresh = record()?.id === id;
    if (isRefresh) {
      refreshing.set(true);
    } else {
      record.set(null);
      status.set('loading');
    }

    return fetch(id).pipe(
      tap((result) => {
        if (gen !== generation) {
          return;
        }
        refreshing.set(false);
        if (!result) {
          status.set('not-found');
          record.set(null);
          return;
        }
        record.set(result);
        status.set('ready');
        // Never surface a previous failure's message on a healthy screen.
        errorMessage.set('errors.generic');
      }),
      catchError((error: ApiError) => {
        if (gen !== generation) {
          return of(undefined);
        }
        refreshing.set(false);
        errorStatus.set(error.statusCode ?? null);
        if (notFoundOn.includes(error.statusCode)) {
          status.set('not-found');
          record.set(null);
          return of(undefined);
        }
        errorMessage.set(error.message || 'errors.generic');
        if (!isRefresh || errorReplacesContent) {
          status.set('error');
        }
        return of(undefined);
      }),
    );
  }

  route.paramMap
    .pipe(
      switchMap((params) => {
        const id = numericRouteId(params.get(paramName));
        if (id === null) {
          status.set('not-found');
          errorStatus.set(null);
          refreshing.set(false);
          record.set(null);
          return EMPTY;
        }

        return merge(reloadRequest, dashboardLanguageChanges).pipe(
          startWith(undefined),
          switchMap(() => load(id)),
        );
      }),
      takeUntilDestroyed(destroyRef),
    )
    .subscribe();

  return {
    status: status.asReadonly(),
    refreshing: refreshing.asReadonly(),
    errorMessage: errorMessage.asReadonly(),
    errorStatus: errorStatus.asReadonly(),
    record: record.asReadonly(),
    reload: () => reloadRequest.next(),
    markNotFound: () => {
      generation++;
      status.set('not-found');
      record.set(null);
      refreshing.set(false);
    },
  };
}
