import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay, tap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CoreConfigMap, TermsDocument, normalizeConfigEntry } from '../models/core-config.models';

@Injectable({ providedIn: 'root' })
export class CoreConfigApiService {
  private readonly api = inject(ApiClient);

  private configsCache$?: Observable<CoreConfigMap | undefined>;
  private readonly tenantTermsCache = new Map<string, Observable<TermsDocument | undefined>>();
  private readonly clientTermsCache = new Map<string, Observable<TermsDocument | undefined>>();

  getConfigs(): Observable<CoreConfigMap | undefined> {
    if (!this.configsCache$) {
      this.configsCache$ = this.api.get<CoreConfigMap>('configs').pipe(
        map((configs) => normalizeConfigMap(configs)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }

    return this.configsCache$;
  }

  saveConfigs(patch: Record<string, unknown>): Observable<void | undefined> {
    return this.api.put<void>('configs', stripFileKeys(patch)).pipe(tap(() => this.invalidate()));
  }

  getTenantTerms(locale = 'default'): Observable<TermsDocument | undefined> {
    return this.cachedTerms(this.tenantTermsCache, locale, 'configs/tenant-terms');
  }

  getClientTerms(locale = 'default'): Observable<TermsDocument | undefined> {
    return this.cachedTerms(this.clientTermsCache, locale, 'configs/client-terms');
  }

  invalidate(): void {
    this.configsCache$ = undefined;
    this.tenantTermsCache.clear();
    this.clientTermsCache.clear();
  }

  private cachedTerms(
    cache: Map<string, Observable<TermsDocument | undefined>>,
    locale: string,
    path: string,
  ): Observable<TermsDocument | undefined> {
    const cached = cache.get(locale);
    if (cached) {
      return cached;
    }

    const request = this.api
      .get<TermsDocument>(path)
      .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    cache.set(locale, request);
    return request;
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

function stripFileKeys(patch: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(patch).filter(([key]) => key !== 'logo' && key !== 'logo_light'),
  );
}
