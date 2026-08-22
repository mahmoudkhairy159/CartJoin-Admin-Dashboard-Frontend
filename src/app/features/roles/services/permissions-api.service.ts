import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, shareReplay, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import {
  PermissionCatalogue,
  PermissionCatalogueEntry,
  PermissionCatalogueGroup,
  PermissionGroupView,
} from '@domain/models/permission-catalogue.model';

@Injectable({ providedIn: 'root' })
export class PermissionsApiService {
  private readonly api = inject(ApiClient);
  private catalogueRequest$?: Observable<readonly PermissionGroupView[]>;

  catalogue(): Observable<readonly PermissionGroupView[]> {
    this.catalogueRequest$ ??= this.api.get<PermissionCatalogue>('permissions').pipe(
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
 * The catalogue is merged from every module's `config/acl.php`, so a single
 * module shipping the wrong shape used to take the whole role editor down:
 * `Storefront` and `Inventory` nested permission keys directly under the group
 * instead of `{ name, sort, permissions }`, and reading `.name.trim()` off
 * that threw before anything rendered.
 *
 * Those two configs are fixed, but one malformed module must not be able to
 * white-screen role editing again — a group with no usable permission list is
 * skipped, and a missing `sort` sorts last rather than poisoning every
 * comparison with `NaN`.
 */
function toPermissionGroupViews(catalogue: PermissionCatalogue): readonly PermissionGroupView[] {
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

function sortWeight(group: PermissionCatalogueGroup): number {
  return Number.isFinite(group?.sort) ? group.sort : Number.MAX_SAFE_INTEGER;
}

function displayGroupLabel(slug: string, group: PermissionCatalogueGroup): string {
  return group?.name?.trim() || slug;
}

function displayPermissionLabel(permission: PermissionCatalogueEntry): string {
  return permission.name?.trim() || permission.key;
}
