import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiError } from '@core/models/api-error.model';
import {
  DEFAULT_DASHBOARD_WIDGET_PERIOD,
  DashboardWidget,
  DashboardWidgetKey,
  DashboardWidgetPeriod,
  isDashboardWidgetKey,
  isDashboardWidgetPeriod,
} from '../models/dashboard-widget.model';

/** Per-call knobs. Only the background flag varies in practice. */
export interface DashboardWidgetRequestOptions {
  /**
   * Opt the request out of the global loading bar
   * (`SKIP_GLOBAL_LOADING`). Used by the manual refresh: the server caches for
   * `cache_ttl_seconds` (300), so a refresh is a cheap background top-up and
   * must not blank the shell behind a progress bar.
   */
  readonly background?: boolean;
}

/**
 * The whole platform-admin Dashboard surface —
 * `Modules/Dashboard/routes/admin-api.php`:
 *
 * ```php
 * Route::prefix('v1')->name('admin-api.')->group(function (): void {
 *   Route::get('dashboard/widgets/{key}', [DashboardController::class, 'show'])->name('dashboard.show');
 * });
 * ```
 *
 * **One route, one verb.** This service composes `ApiClient` rather than
 * extending `CrudApiService<T>` for the reason `WalletApiService` gives:
 * `CrudApiService` models a REST collection with `list`/`show`/`create`/
 * `update`/`destroy` over a numeric id. There is no widget *resource* — no
 * collection path, no id, nothing to create or delete, and no pagination.
 * Inheriting would hand callers five methods that map to no endpoint.
 *
 * No method sets `X-Tenant-ID`; that header belongs to the vendor portal and
 * the guest storefront. This endpoint takes no tenant scope at all — the
 * service derives it from the authenticated actor.
 */
@Injectable({ providedIn: 'root' })
export class DashboardWidgetsApiService {
  private readonly api = inject(ApiClient);

  /**
   * `GET /dashboard/widgets/{key}?period=…` — `dashboard.show`.
   *
   * `key` and `period` are both **closed sets held client-side**: there is no
   * registry endpoint, and `DashboardService::widget()` throws
   * `ModelNotFoundException` → **404** for anything outside them. Rather than
   * spend a round trip discovering that, an out-of-contract argument is
   * rejected here and no request is issued at all. The types make it
   * unreachable in practice; the guard covers a value that arrived from
   * outside the type system (a stale URL, a persisted preference).
   *
   * The response `data` is the flat widget envelope — `{ key, period,
   * available, data, generated_at, cache_ttl_seconds }`. There is no
   * pagination and nothing for `ApiClient` to normalize.
   */
  widget(
    key: DashboardWidgetKey,
    period: DashboardWidgetPeriod = DEFAULT_DASHBOARD_WIDGET_PERIOD,
    options: DashboardWidgetRequestOptions = {},
  ): Observable<DashboardWidget | undefined> {
    if (!isDashboardWidgetKey(key) || !isDashboardWidgetPeriod(period)) {
      // Mirrors what the backend would answer, so callers have exactly one
      // "this widget is not in the registry" path to handle: hide the tile.
      // `errors.notFound` is an object (title + message) used by the 404 page;
      // an `ApiError.message` must be a leaf or the toast renders the raw key.
      return throwError(
        () => ({ statusCode: 404, message: 'errors.notFound.message' }) satisfies ApiError,
      );
    }

    return this.api.get<DashboardWidget>(`dashboard/widgets/${key}`, {
      params: toQueryParams({ period }),
      ...(options.background
        ? { context: new HttpContext().set(SKIP_GLOBAL_LOADING, true) }
        : {}),
    });
  }
}
