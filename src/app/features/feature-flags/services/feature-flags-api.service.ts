import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';

/** One feature-flag row (`FeatureFlagResource`, Modules/Settings). */
export interface FeatureFlag {
  id: number;
  key: string;
  display_name: string;
  /** null = platform-wide default row. */
  tenant_id: number | null;
  scope: 'platform' | 'tenant';
  is_enabled: boolean;
  updated_at: string;
}

/**
 * `GET /settings/feature-flags`, `PUT /settings/feature-flags/{key}` —
 * verified against Modules/Settings/routes/admin-api.php and
 * FeatureFlagController. PUT body: `{ is_enabled: boolean, tenant_id?: number }`.
 * Unknown keys 422 with an `errors.key` entry.
 */
@Injectable({ providedIn: 'root' })
export class FeatureFlagsApiService {
  private readonly resourcePath = 'settings/feature-flags';

  private readonly api = inject(ApiClient);

  all(): Observable<readonly FeatureFlag[] | undefined> {
    return this.api
      .get<FeatureFlag[] | { feature_flags: readonly FeatureFlag[] }>(this.resourcePath)
      .pipe(
        map((response) =>
          Array.isArray(response) ? response : (response?.feature_flags ?? []),
        ),
      );
  }

  update(
    key: string,
    payload: { is_enabled: boolean; tenant_id?: number },
  ): Observable<FeatureFlag | undefined> {
    return this.api.put<FeatureFlag>(`${this.resourcePath}/${key}`, payload);
  }
}
