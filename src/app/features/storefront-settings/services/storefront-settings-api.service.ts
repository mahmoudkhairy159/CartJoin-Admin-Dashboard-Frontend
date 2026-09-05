import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { StorefrontSettings } from '@domain/models/storefront-settings.model';

/**
 * `Modules/Storefront/routes/admin-api.php:19-23` — the **entire** platform-admin
 * surface of the Storefront module is one route:
 *
 * ```php
 * Route::prefix('storefront')->group(function () {
 *     Route::get('/settings', [StorefrontSettingsController::class, 'show']);
 * });
 * ```
 *
 * So this is deliberately **not** a `CrudApiService`: there is no list, no
 * show-by-id, no create/update/delete, no toggle and no export to inherit. A
 * single `show()` is the whole client.
 *
 * Two contract details this service exists to pin down:
 *
 * 1. **The query param is `tenant_id`, snake_case.** The controller reads
 *    `request()->query('tenant_id')`
 *    (`Controllers/Admin/StorefrontSettingsController.php:40`) — the platform's
 *    usual camelCase filter convention (`?tenantId=`) does **not** apply here,
 *    and sending it would silently fall through to the `<= 0` branch and 422.
 * 2. **A missing/invalid id is a 422, not a 404** (`:42-48`). We refuse to
 *    issue the request at all in that case: the round trip can only produce an
 *    error, and firing it would also let a stray `0` reach the server.
 *
 * No `X-Tenant-ID` header is set anywhere — that header belongs to the vendor
 * and storefront guards (CLAUDE.md hard rule 2), and this app has no
 * interceptor that could add one.
 */
@Injectable({ providedIn: 'root' })
export class StorefrontSettingsApiService {
  private readonly api = inject(ApiClient);

  /** `storefront/settings`, not `storefront-settings` — the route nests under a prefix. */
  private readonly resourcePath = 'storefront/settings';

  /**
   * Loads one tenant's storefront settings.
   *
   * ⚠️ **Side effect, verified in source:** any *positive* id succeeds, even an
   * id that belongs to no tenant. `StorefrontSettingsService::get()`
   * (`App/Services/StorefrontSettingsService.php:27-36`) falls through to
   * `createForTenant()` when no row exists, so asking about tenant `999`
   * **creates** a default row for it and answers `200`. Callers must therefore
   * only ever pass an id the operator picked out of the tenant dropdown — see
   * the viewer component, which is the only caller.
   */
  show(tenantId: number | null | undefined): Observable<StorefrontSettings | undefined> {
    if (!isPositiveInteger(tenantId)) {
      // Mirrors the server's own guard rather than probing it: same status and
      // shape, so the component's 422 branch is exercised identically whether
      // the rejection came from here or from the controller.
      return throwError(
        (): ApiError => ({
          statusCode: 422,
          message: 'storefrontSettings.tenant.required',
          errors: { tenant_id: ['storefrontSettings.tenant.required'] },
        }),
      );
    }

    return this.api.get<StorefrontSettings>(this.resourcePath, {
      params: toQueryParams({ tenant_id: tenantId }),
    });
  }
}

function isPositiveInteger(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}
