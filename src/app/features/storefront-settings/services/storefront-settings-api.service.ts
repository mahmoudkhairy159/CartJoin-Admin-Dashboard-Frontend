import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { StorefrontSettings } from '@domain/models/storefront-settings.model';

/**
 * Read-only settings endpoint in `Modules/Storefront/routes/admin-api.php`.
 * `ShowStorefrontSettingsRequest` normalizes query names and requires one
 * consistent positive integer. The admin client sends only `tenant_id`.
 */
@Injectable({ providedIn: 'root' })
export class StorefrontSettingsApiService {
  private readonly api = inject(ApiClient);

  /** `storefront/settings`, not `storefront-settings` — the route nests under a prefix. */
  private readonly resourcePath = 'storefront/settings';

  /**
   * Only request stores confirmed by the picker. On first access the backend
   * locks the tenant before creating defaults. A missing tenant returns 404.
   */
  show(tenantId: number | null | undefined): Observable<StorefrontSettings | undefined> {
    if (!isPositiveInteger(tenantId)) {
      // Mirrors the server's own guard rather than probing it: same status and
      // shape, so the component's 422 branch is exercised identically whether
      // the rejection came from here or from the controller.
      return throwError((): ApiError => ({
        statusCode: 422,
        message: 'storefrontSettings.tenant.required',
        errors: { tenant_id: ['storefrontSettings.tenant.required'] },
      }));
    }

    return this.api.get<StorefrontSettings>(this.resourcePath, {
      params: toQueryParams({ tenant_id: tenantId }),
    });
  }
}

function isPositiveInteger(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}
