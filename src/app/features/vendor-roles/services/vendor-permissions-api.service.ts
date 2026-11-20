import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import {
  VendorPermissionCatalogue,
  VendorPermissionEntry,
  VendorPermissionGroup,
} from '../models/vendor-permission.model';

@Injectable({ providedIn: 'root' })
export class VendorPermissionsApiService {
  private readonly api = inject(ApiClient);
  private readonly cache = inject(ReferenceDataCache);

  catalogue(): Observable<readonly PermissionGroupView[]> {
    return this.cache.read('permission-catalogue', { path: 'vendor-permissions' }, () =>
      this.api
        .get<VendorPermissionCatalogue>('vendor-permissions')
        .pipe(map((catalogue) => toPermissionGroupViews(catalogue ?? {}))),
    );
  }
}

function toPermissionGroupViews(
  catalogue: VendorPermissionCatalogue,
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

function sortWeight(group: VendorPermissionGroup): number {
  return Number.isFinite(group?.sort) ? group.sort : Number.MAX_SAFE_INTEGER;
}

function displayGroupLabel(slug: string, group: VendorPermissionGroup): string {
  return readableCatalogueLabel(group.name, slug);
}

function displayPermissionLabel(permission: VendorPermissionEntry): string {
  return readableCatalogueLabel(permission.label ?? permission.name, permission.key);
}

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
