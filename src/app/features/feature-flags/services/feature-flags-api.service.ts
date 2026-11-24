import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { Paginated } from '@core/models/paginated.model';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';

/** One feature-flag row (`FeatureFlagResource`, Modules/Settings). */
export interface FeatureFlag {
  id: number;
  key: string;
  display_name: string;
  /** null = platform-wide default row. */
  tenant_id: number | null;
  scope: 'platform' | 'tenant';
  deprecated?: boolean;
  status?: 'retired';
  writable?: boolean;
  is_enabled: boolean;
  updated_at: string;
}

/**
 * Settings exposes a paginated inventory and distinct write paths for
 * platform rows and tenant overrides. The write body only carries the value.
 */
export interface FeatureFlagPage extends Paginated<FeatureFlag> {
  counts?: { enabled: number; platform: number; tenant: number };
}

@Injectable({ providedIn: 'root' })
export class FeatureFlagsApiService {
  private readonly resourcePath = 'settings/feature-flags';

  private readonly api = inject(ApiClient);

  all(page?: number, perPage?: number): Observable<FeatureFlagPage | undefined> {
    return this.api.get<FeatureFlagPage>(this.resourcePath, {
      params: offsetPageParams(page, perPage),
    });
  }

  update(
    flag: Pick<FeatureFlag, 'key' | 'scope' | 'tenant_id'>,
    isEnabled: boolean,
  ): Observable<FeatureFlag | undefined> {
    const key = encodeURIComponent(flag.key);
    const tenantId = flag.tenant_id;
    if (flag.scope === 'platform' && tenantId === null) {
      return this.api.put<FeatureFlag>(`${this.resourcePath}/platform/${key}`, {
        is_enabled: isEnabled,
      });
    }
    if (
      flag.scope === 'tenant' &&
      tenantId !== null &&
      Number.isSafeInteger(tenantId) &&
      tenantId > 0
    ) {
      return this.api.put<FeatureFlag>(`${this.resourcePath}/tenants/${tenantId}/${key}`, {
        is_enabled: isEnabled,
      });
    }
    return throwError(() => ({ statusCode: 422, message: 'errors.generic' }));
  }
}
