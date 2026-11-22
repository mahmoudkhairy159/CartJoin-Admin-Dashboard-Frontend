import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { SETTINGS_REVISION, settingsWriteOptions } from '@core/api/settings-revision';
import { type SettingsFormSecretStatus } from '@shared/components/settings-form/settings-form.component';

/**
 * Single platform-setting entry as returned by
 * `PlatformSettingResource` (Modules/Settings).
 */
interface PlatformSettingEntry {
  key: string;
  type: 'string' | 'boolean' | 'number' | 'file';
  section: string;
  display_name: string;
  is_encrypted: boolean;
  is_configured?: boolean;
  secret_status?: SettingsFormSecretStatus;
  value: string | number | boolean | null;
}

/** Form-ready entry: booleans normalized to 0/1, matching Core's convention. */
export interface PlatformSettingFormEntry extends Omit<
  PlatformSettingEntry,
  'value' | 'is_configured' | 'secret_status'
> {
  value: string | number | null;
  validation: readonly string[];
  secretStatus?: SettingsFormSecretStatus;
}

/**
 * `GET/PUT /settings/platform` — verified against
 * Modules/Settings/routes/admin-api.php. Single-row-per-key platform-wide
 * settings resource (not a paginated CRUD list). The ApiClient already
 * unwraps the `{data: [...]}` envelope.
 *
 * PUT validation is rules-from-registry on the backend
 * (UpdatePlatformSettingRequest + ValidatesRegistryPayload): unknown keys and
 * empty payloads return 422 with per-key `errors`.
 */
@Injectable({ providedIn: 'root' })
export class PlatformSettingsApiService {
  private readonly resourcePath = 'settings/platform';

  private readonly api = inject(ApiClient);

  all(
    onRevision?: (revision: string | null) => void,
  ): Observable<readonly PlatformSettingFormEntry[] | undefined> {
    return this.api
      .requestWithResponse<readonly PlatformSettingEntry[]>('GET', this.resourcePath)
      .pipe(
        map(({ data, headers }) => {
          onRevision?.(headers.get(SETTINGS_REVISION));
          return (data ?? []).map(normalizeEntry);
        }),
      );
  }

  update(patch: Record<string, unknown>, revision: string | null = null): Observable<undefined> {
    return this.api.put<undefined>(this.resourcePath, patch, settingsWriteOptions(revision));
  }
}

function normalizeEntry(entry: PlatformSettingEntry): PlatformSettingFormEntry {
  const { value, is_configured, secret_status, ...rest } = entry;
  if (entry.is_encrypted) {
    const configured = is_configured ?? value === '********';
    return {
      ...rest,
      validation: [],
      value: null,
      secretStatus: secret_status ?? (configured ? 'configured' : 'not_configured'),
    };
  }

  if (entry.type === 'boolean') {
    return {
      ...rest,
      validation: [],
      value: value === true || value === 1 || value === '1' ? 1 : 0,
    };
  }

  if (entry.type === 'number') {
    const numeric = value === null || value === '' ? NaN : Number(value);
    return { ...rest, validation: [], value: Number.isFinite(numeric) ? numeric : null };
  }

  return { ...rest, validation: [], value: value === null ? null : String(value) };
}
