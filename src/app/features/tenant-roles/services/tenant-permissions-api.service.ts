import { Injectable } from '@angular/core';
import { Observable, catchError, map, shareReplay, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { SessionStore } from '@core/auth/session.store';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import {
  TenantPermissionCatalogue,
  TenantPermissionEntry,
  TenantPermissionGroup,
} from '../models/tenant-permission.model';

@Injectable({ providedIn: 'root' })
export class TenantPermissionsApiService {
  private catalogueRequest$?: Observable<readonly PermissionGroupView[]>;
  private sessionToken?: string;

  constructor(
    private readonly api: ApiClient,
    private readonly session: SessionStore,
  ) {}

  catalogue(): Observable<readonly PermissionGroupView[]> {
    const token = this.session.credential()?.token;
    if (token !== this.sessionToken) {
      this.sessionToken = token;
      this.catalogueRequest$ = undefined;
    }

    this.catalogueRequest$ ??= this.api
      .get<TenantPermissionCatalogue>('tenant-permissions')
      .pipe(
        map((catalogue) => toPermissionGroupViews(catalogue ?? {})),
        catchError((error: unknown) => {
          this.catalogueRequest$ = undefined;
          return throwError(() => error);
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    return this.catalogueRequest$;
  }
}

/**
 * The catalogue is merged from every module's `config/tenant_acl.php`, so one
 * module shipping the wrong shape used to take the whole tenant-role form
 * down: `Inventory` grouped bare key strings under sub-headings instead of
 * `{ name, sort, permissions }`, and `.map()` on the missing array threw
 * before anything rendered.
 *
 * That config is fixed, but one malformed module must not be able to
 * white-screen role editing again — a group with no usable permission list is
 * skipped, and a missing `sort` sorts last rather than poisoning every
 * comparison with `NaN`.
 */
function toPermissionGroupViews(
  catalogue: TenantPermissionCatalogue,
): readonly PermissionGroupView[] {
  return Object.entries(catalogue ?? {})
    .filter(([, group]) => Array.isArray(group?.permissions))
    .sort(([, left], [, right]) => sortWeight(left) - sortWeight(right))
    .map(([slug, group]) => ({
      slug,
      label: displayGroupLabel(slug, group),
      permissions: group.permissions.map((permission) => ({
        key: permission.key,
        label: displayPermissionLabel(permission),
      })),
    }));
}

function sortWeight(group: TenantPermissionGroup): number {
  return Number.isFinite(group?.sort) ? group.sort : Number.MAX_SAFE_INTEGER;
}

function displayGroupLabel(slug: string, group: TenantPermissionGroup): string {
  return readableCatalogueLabel(group.name, slug);
}

function displayPermissionLabel(permission: TenantPermissionEntry): string {
  return readableCatalogueLabel(permission.label ?? permission.name, permission.key);
}

/**
 * The backend sometimes returns Laravel translation identifiers rather than
 * resolved copy. Humanize their final segment so a raw identifier is never
 * rendered; tenant permission keys themselves remain opaque and untouched.
 */
function readableCatalogueLabel(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return fallback;
  }
  if (!trimmed.includes('::')) {
    return trimmed;
  }

  const leaf = trimmed.split('.').at(-1) ?? trimmed;
  const words = leaf.replace(/[-_]+/g, ' ').trim();
  return words ? words[0]!.toUpperCase() + words.slice(1) : fallback;
}
