import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { Paginated } from '@core/models/paginated.model';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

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
    key: string,
    payload: { is_enabled: boolean; tenant_id?: number },
  ): Observable<FeatureFlag | undefined> {
    return this.api.put<FeatureFlag>(`${this.resourcePath}/${key}`, payload);
  }
}
