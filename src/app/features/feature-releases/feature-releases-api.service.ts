import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { settingsWriteOptions } from '@core/api/settings-revision';

const RELEASES_PATH = 'settings/feature-releases';
export const FLASH_SALE_RELEASE_KEY = 'flash-sales.buyer';
export const FLASH_SALE_RELEASE_PATH = featureReleasePath(FLASH_SALE_RELEASE_KEY);

export function featureReleasePath(key: string): string {
  return `${RELEASES_PATH}/${encodeURIComponent(key)}`;
}

export interface FeatureReleasePolicy {
  enabled: boolean;
  percentage: number;
  tenant_ids: number[];
  excluded_tenant_ids?: number[];
  owner: string | null;
  expires_at: string | null;
}

export interface FeatureRelease extends FeatureReleasePolicy {
  key: string;
  label: string;
  description: string;
  expired: boolean;
  source: 'legacy_snapshot' | 'legacy_environment' | 'database' | 'policy_unavailable';
  deployment_override: 'off' | 'legacy' | null;
  revision: number;
  gate_keys?: string[];
  policy_available?: boolean;
  quarantined_tenant_ids?: number[];
  rollout?: FeatureRollout | null;
  completed?: boolean;
}

export type FeatureRolloutStatus =
  | 'draft'
  | 'pending_approval'
  | 'scheduled'
  | 'rolling_out'
  | 'paused'
  | 'completed'
  | 'rolled_back';

export type FeatureRolloutAction =
  'submit' | 'approve' | 'advance' | 'pause' | 'resume' | 'rollback' | 'complete';

export interface FeatureRolloutStage {
  id: number;
  position: number;
  scheduled_at: string;
  applied_at: string | null;
  policy: FeatureReleasePolicy;
}

export interface FeatureRollout {
  id: number;
  status: FeatureRolloutStatus;
  approval_required: boolean;
  requested_by: number | null;
  approved_by: number | null;
  reason: string;
  stages: FeatureRolloutStage[];
  last_error?: string | null;
  next_stage_at?: string | null;
  completed_at?: string | null;
  attempts?: number;
}

export type FeatureRolloutStageDraft = FeatureReleasePolicy & { scheduled_at: string };

export interface FeatureRolloutDraft {
  reason: string;
  stages: FeatureRolloutStageDraft[];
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
  approval_required?: boolean;
}

export interface FeatureReleaseNotice {
  status: 'queued' | 'delivered' | 'cancelled';
  recipient_count: number;
}

export interface FeatureReleaseHealth {
  revision: number;
  next_stage_at?: string | null;
  schedule_lag_seconds: number | null;
  expires_at: string | null;
  expiry_warning: boolean;
  quote_conflicts_24h: number | null;
  reservation_rejections_24h: number | null;
  notice: FeatureReleaseNotice | null;
  completed: boolean;
}

export interface FeatureReleaseNoticePayload {
  title: { en: string; ar: string };
  body: { en: string; ar: string };
  tenant_ids: number[];
}

@Injectable({ providedIn: 'root' })
export class FeatureReleasesApiService {
  private readonly api = inject(ApiClient);

  list() {
    return this.api.get<FeatureRelease[]>(RELEASES_PATH);
  }

  get(key = FLASH_SALE_RELEASE_KEY) {
    return this.api.get<FeatureRelease>(featureReleasePath(key));
  }

  health(key: string) {
    return this.api.get<FeatureReleaseHealth>(`${featureReleasePath(key)}/health`);
  }

  publishNotice(key: string, notice: FeatureReleaseNoticePayload, revision: number) {
    return this.api.post<FeatureReleaseNotice>(
      `${featureReleasePath(key)}/notices`,
      notice,
      settingsWriteOptions(String(revision)),
    );
  }

  preview(tenantId: number, candidate?: FeatureReleasePolicy, key = FLASH_SALE_RELEASE_KEY) {
    return this.api.post<ReleasePreview>(`${featureReleasePath(key)}/preview`, {
      tenant_id: tenantId,
      ...(candidate ? { candidate } : {}),
    });
  }

  update(
    policy: FeatureReleasePolicy,
    reason: string,
    revision: number,
    key = FLASH_SALE_RELEASE_KEY,
  ) {
    return this.api.put<FeatureRelease>(
      featureReleasePath(key),
      { ...policy, reason },
      settingsWriteOptions(String(revision)),
    );
  }

  saveDraft(key: string, draft: FeatureRolloutDraft, rolloutId: number | null, revision: number) {
    const path = `${featureReleasePath(key)}/rollouts`;
    const options = settingsWriteOptions(String(revision));
    return rolloutId === null
      ? this.api.post<FeatureRelease>(path, draft, options)
      : this.api.put<FeatureRelease>(`${path}/${rolloutId}`, draft, options);
  }

  transition(
    key: string,
    rolloutId: number,
    action: FeatureRolloutAction,
    reason: string,
    revision: number,
  ) {
    return this.releaseAction(key, `rollouts/${rolloutId}/${action}`, reason, revision);
  }

  releaseAction(key: string, action: string, reason: string, revision: number) {
    return this.api.post<FeatureRelease>(
      `${featureReleasePath(key)}/${action}`,
      { reason },
      settingsWriteOptions(String(revision)),
    );
  }
}
