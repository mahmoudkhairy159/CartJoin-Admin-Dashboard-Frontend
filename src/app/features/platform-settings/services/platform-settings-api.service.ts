import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';

/**
 * Single platform-setting entry as returned by
 * `PlatformSettingResource` (Modules/Settings).
 */
export interface PlatformSettingEntry {
  key: string;
  type: 'string' | 'boolean' | 'number' | 'file';
  section: string;
  display_name: string;
  is_encrypted: boolean;
  /** Masked (never the real value) when `is_encrypted` is true. */
  value: string | number | boolean | null;
}

/** Form-ready entry: booleans normalized to 0/1, matching Core's convention. */
export interface PlatformSettingFormEntry extends Omit<PlatformSettingEntry, 'value'> {
  value: string | number | null;
  validation: readonly string[];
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

  all(): Observable<readonly PlatformSettingFormEntry[] | undefined> {
    return this.api
      .get<readonly PlatformSettingEntry[]>(this.resourcePath)
      .pipe(map((entries) => (entries ?? []).map(normalizeEntry)));
  }

  update(patch: Record<string, unknown>): Observable<undefined> {
    return this.api.put<undefined>(this.resourcePath, patch);
  }
}

function normalizeEntry(entry: PlatformSettingEntry): PlatformSettingFormEntry {
  const { value, ...rest } = entry;

  if (entry.type === 'boolean') {
    return {
      ...rest,
      validation: [],
      value: value === true || value === 1 || value === '1' ? 1 : 0,
    };
  }

  if (entry.type === 'number') {
    const numeric = typeof value === 'number' ? value : Number(value);
    return { ...rest, validation: [], value: Number.isFinite(numeric) ? numeric : null };
  }

  return { ...rest, validation: [], value: value === null ? null : String(value) };
}
