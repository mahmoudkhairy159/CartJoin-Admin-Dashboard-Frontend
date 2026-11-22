import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { settingsWriteOptions } from '@core/api/settings-revision';

export const FLASH_SALE_RELEASE_PATH = 'settings/feature-releases/flash-sales.buyer';

export interface FeatureReleasePolicy {
  enabled: boolean;
  percentage: number;
  tenant_ids: number[];
  owner: string | null;
  expires_at: string | null;
}

export interface FeatureRelease extends FeatureReleasePolicy {
  key: string;
  label: string;
  description: string;
  expired: boolean;
  source: 'legacy_snapshot' | 'legacy_environment' | 'database';
  deployment_override: 'off' | 'legacy' | null;
  revision: number;
}

interface ReleaseDecision {
  available: boolean;
  reason: string;
  bucket: number | null;
}

export interface ReleasePreview {
  tenant_id: number;
  configured: ReleaseDecision;
  effective: ReleaseDecision;
}

@Injectable({ providedIn: 'root' })
export class FeatureReleasesApiService {
  private readonly api = inject(ApiClient);

  get() {
    return this.api.get<FeatureRelease>(FLASH_SALE_RELEASE_PATH);
  }

  preview(tenantId: number, candidate?: FeatureReleasePolicy) {
    return this.api.post<ReleasePreview>(`${FLASH_SALE_RELEASE_PATH}/preview`, {
      tenant_id: tenantId,
      ...(candidate ? { candidate } : {}),
    });
  }

  update(policy: FeatureReleasePolicy, reason: string, revision: number) {
    return this.api.put<FeatureRelease>(
      FLASH_SALE_RELEASE_PATH,
      { ...policy, reason },
      settingsWriteOptions(String(revision)),
    );
  }
}
