import { Injectable, signal } from '@angular/core';
import { defer, finalize, Observable, shareReplay, take, tap } from 'rxjs';
import type { QueryParamValue } from './index.js';

const MINUTE_MS = 60_000;
const MAX_ENTRIES = 128;

export const REFERENCE_CACHE_TTL_MS = {
  geography: 15 * MINUTE_MS,
  currencies: 5 * MINUTE_MS,
  configuration: MINUTE_MS,
  'permission-catalogue': 5 * MINUTE_MS,
  tags: 2 * MINUTE_MS,
  colors: 2 * MINUTE_MS,
  'inventory-locations': MINUTE_MS,
  'public-plans': 2 * MINUTE_MS,
  'shipping-reference': 2 * MINUTE_MS,
  'guided-tours': 10 * MINUTE_MS,
  'catalog-categories': 2 * MINUTE_MS,
  'public-branches': 2 * MINUTE_MS,
} as const;

export type ReferenceCacheDomain = keyof typeof REFERENCE_CACHE_TTL_MS;
export type ReferenceCacheParams = Readonly<Record<string, QueryParamValue>>;

export interface ReferenceCacheRequest {
  domain: ReferenceCacheDomain;
  scope: string | null;
  locale: string;
  params?: ReferenceCacheParams;
}

export interface ReferenceCacheInvalidation {
  scope?: string;
  params?: ReferenceCacheParams;
}

interface CacheEntry {
  request: ReferenceCacheRequest;
  expiresAt: number | null;
  response: Observable<unknown>;
}

/** In-memory, explicitly opted-in reference responses. Each injector owns its entries. */
@Injectable({ providedIn: 'root' })
export class ReferenceCache {
  private readonly entries = new Map<string, CacheEntry>();

  read<T>(request: ReferenceCacheRequest, load: () => Observable<T>): Observable<T> {
    return defer(() => {
      if (request.scope === null) return load();

      const key = cacheKey(request);
      const now = Date.now();
      const existing = this.entries.get(key);
      if (existing && (existing.expiresAt === null || existing.expiresAt > now)) {
        this.entries.delete(key);
        this.entries.set(key, existing);
        return existing.response as Observable<T>;
      }

      this.prune(now);
      if (this.entries.size >= MAX_ENTRIES) return load();

      const forget = () => {
        if (this.entries.get(key) === entry) this.entries.delete(key);
      };
      const entry: CacheEntry = {
        request,
        expiresAt: null,
        response: defer(load).pipe(
          tap({
            next: (value) => {
              if (value === undefined) {
                forget();
                return;
              }
              entry.expiresAt = Date.now() + REFERENCE_CACHE_TTL_MS[request.domain];
            },
            error: forget,
            complete: () => {
              if (entry.expiresAt === null) forget();
            },
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        ),
      };
      this.entries.set(key, entry);
      return entry.response as Observable<T>;
    });
  }

  invalidate(domain: ReferenceCacheDomain, filter: ReferenceCacheInvalidation = {}): void {
    for (const [key, { request }] of this.entries) {
      if (
        request.domain === domain &&
        (filter.scope === undefined || request.scope === filter.scope) &&
        Object.entries(filter.params ?? {}).every(
          ([name, value]) => JSON.stringify(request.params?.[name]) === JSON.stringify(value),
        )
      ) {
        this.entries.delete(key);
      }
    }
  }

  clear(): void {
    this.entries.clear();
  }

  private prune(now: number): void {
    let oldestSettled: string | undefined;
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt === null) continue;
      if (entry.expiresAt <= now) this.entries.delete(key);
      else oldestSettled ??= key;
    }

    if (this.entries.size >= MAX_ENTRIES && oldestSettled !== undefined) {
      this.entries.delete(oldestSettled);
    }
  }
}

function cacheKey({ domain, scope, locale, params = {} }: ReferenceCacheRequest): string {
  const values = Object.keys(params)
    .filter((name) => params[name] !== undefined)
    .sort()
    .map((name) => [name, params[name]]);
  return JSON.stringify([domain, scope, locale, values]);
}

/** Keeps a reactive view of a cached reference read for synchronous table cells. */
export function createReferenceSnapshot<T>(
  readIdentity: () => string | null,
  load: () => Observable<T | undefined>,
): () => T | undefined {
  const revision = signal(0);
  let current: { identity: string; value: T } | undefined;
  let pendingIdentity: string | undefined;

  return () => {
    const identity = readIdentity();
    if (identity === null) return undefined;

    revision();
    if (pendingIdentity !== identity) {
      pendingIdentity = identity;
      load()
        .pipe(
          take(1),
          finalize(() => {
            queueMicrotask(() => {
              if (pendingIdentity === identity) pendingIdentity = undefined;
            });
          }),
        )
        .subscribe({
          next: (value) => {
            if (
              value !== undefined &&
              readIdentity() === identity &&
              (current?.identity !== identity || current.value !== value)
            ) {
              current = { identity, value };
              // Synchronous hits can occur while Angular renders a table cell.
              queueMicrotask(() => revision.update((previous) => previous + 1));
            }
          },
          error: () => undefined,
        });
    }
    return current?.identity === identity ? current.value : undefined;
  };
}
