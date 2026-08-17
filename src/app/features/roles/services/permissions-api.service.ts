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

function toPermissionGroupViews(catalogue: PermissionCatalogue): readonly PermissionGroupView[] {
  return Object.entries(catalogue)
    .sort(([, left], [, right]) => left.sort - right.sort)
    .map(([slug, group]) => ({
      slug,
      label: displayGroupLabel(slug, group),
      permissions: group.permissions.map((permission) => ({
        key: permission.key,
        label: displayPermissionLabel(permission),
      })),
    }));
}

function displayGroupLabel(slug: string, group: PermissionCatalogueGroup): string {
  return group.name.trim() || slug;
}

function displayPermissionLabel(permission: PermissionCatalogueEntry): string {
  return permission.name?.trim() || permission.key;
}
