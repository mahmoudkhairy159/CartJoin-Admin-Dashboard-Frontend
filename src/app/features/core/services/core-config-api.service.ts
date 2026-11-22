import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { SETTINGS_REVISION, settingsWriteOptions } from '@core/api/settings-revision';
import { CoreConfigMap, TermsDocument, normalizeConfigEntry } from '../models/core-config.models';

@Injectable({ providedIn: 'root' })
export class CoreConfigApiService {
  private readonly api = inject(ApiClient);
  private readonly cache = inject(ReferenceDataCache);

  getConfigs(
    onRevision?: (revision: string | null) => void,
  ): Observable<CoreConfigMap | undefined> {
    return this.cache
      .read('configuration', { path: 'configs' }, () =>
        this.api.requestWithResponse<CoreConfigMap>('GET', 'configs'),
      )
      .pipe(
        map(({ data, headers }) => {
          onRevision?.(headers.get(SETTINGS_REVISION));
          return normalizeConfigMap(data);
        }),
      );
  }

  saveConfigs(
    patch: Record<string, unknown>,
    revision: string | null = null,
  ): Observable<void | undefined> {
    return this.api
      .put<void>('configs', patch, settingsWriteOptions(revision))
      .pipe(tap(() => this.invalidate()));
  }

  getTenantTerms(locale = 'default'): Observable<TermsDocument | undefined> {
    return this.cachedTerms(locale, 'configs/tenant-terms');
  }

  getClientTerms(locale = 'default'): Observable<TermsDocument | undefined> {
    return this.cachedTerms(locale, 'configs/client-terms');
  }

  invalidate(): void {
    this.cache.invalidate('configuration');
  }

  private cachedTerms(locale: string, path: string): Observable<TermsDocument | undefined> {
    return this.cache.read('configuration', { path, termLocale: locale }, () =>
      this.api.get<TermsDocument>(path),
    );
  }
}

function normalizeConfigMap(configs: CoreConfigMap | undefined): CoreConfigMap | undefined {
  if (!configs) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(configs).map(([key, entry]) => [key, normalizeConfigEntry(entry)]),
  );
}
