import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  BranchLifecycleChange,
  BranchLifecyclePreview,
  TenantBranch,
  TenantBranchListItem,
} from '@domain/models/tenant-branch.model';
import { ExportJobDispatch } from '@domain/models/export-job.model';
import { TenantBranchListQuery } from '../models/tenant-branch-filters.model';
import {
  TenantBranchCreatePayload,
  TenantBranchUpdatePayload,
} from '../models/tenant-branch-payload.model';

export interface TenantBranchWriteOptions {
  context?: HttpContext;
}

/** Accepts a stale `tenant_id` so a form model can never resubmit it (FR-022). */
export type TenantBranchUpdateInput = TenantBranchUpdatePayload & {
  tenant_id?: number | null;
};

/**
 * Branches have no active state and no `toggle-is-active` route (R-105), so —
 * unlike every resource cloned from the Admins blueprint — this service is
 * constructed **without** a `toggleActiveVerb`, and the inherited
 * {@link toggleActive} is overridden to throw rather than address a route that
 * does not exist.
 *
 * No `importFileValidator` is registered either: the base class turns whatever
 * the validator returns into an error *message*, but the shared branch/tenant
 * validator returns a failure *code* (`'tooLarge'`). The import dialog owns
 * that mapping, so the check lives there and only there.
 */
@Injectable({ providedIn: 'root' })
export class TenantBranchesApiService extends CrudApiService<
  TenantBranch,
  number,
  TenantBranchListItem
> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'tenant-branches');
  }

  removalPreview(id: number) {
    return this.api.get<BranchLifecyclePreview>(`${this.resourcePath}/${id}/removal-preview`);
  }

  changeLifecycle(id: number, payload: BranchLifecycleChange) {
    return this.api.put<TenantBranch>(`${this.resourcePath}/${id}/lifecycle`, payload);
  }

  override list(
    query: TenantBranchListQuery = {},
  ): Observable<Paginated<TenantBranchListItem> | undefined> {
    return this.api.get<Paginated<TenantBranchListItem>>(this.resourcePath, {
      params: toQueryParams(toBranchQueryRecord(query)),
    });
  }

  /**
   * A tenant's own branches. The route puts the literal segment first —
   * `tenant-branches/tenant/{tenantId}` (R-106) — which `CrudApiService` has
   * no shape for, so the path is written out. The tenant id rides the path,
   * so no `tenantId` param is sent.
   */
  listByTenant(
    tenantId: number,
    query: TenantBranchListQuery = {},
  ): Observable<Paginated<TenantBranchListItem> | undefined> {
    return this.api.get<Paginated<TenantBranchListItem>>(
      `${this.resourcePath}/tenant/${tenantId}`,
      {
        params: toQueryParams(toBranchQueryRecord(query, { omitTenantId: true })),
      },
    );
  }

  override create(
    payload: TenantBranchCreatePayload,
    options?: TenantBranchWriteOptions,
  ): Observable<TenantBranch | undefined>;
  override create(payload: Partial<TenantBranch> | FormData): Observable<TenantBranch | undefined>;
  override create(
    payload: TenantBranchCreatePayload | Partial<TenantBranch> | FormData,
    options: TenantBranchWriteOptions = {},
  ): Observable<TenantBranch | undefined> {
    return this.api.post<TenantBranch>(this.resourcePath, payload, options);
  }

  override update(
    id: number,
    payload: TenantBranchUpdateInput,
    options?: TenantBranchWriteOptions,
  ): Observable<TenantBranch | undefined>;
  override update(id: number, payload: Partial<TenantBranch>): Observable<TenantBranch | undefined>;
  override update(
    id: number,
    payload: TenantBranchUpdateInput | Partial<TenantBranch>,
    options: TenantBranchWriteOptions = {},
  ): Observable<TenantBranch | undefined> {
    // The owning tenant is fixed at creation (FR-022); strip a stale value so
    // a recycled form model can never resubmit it.
    const { tenant_id: _tenantId, ...rest } = payload as TenantBranchUpdateInput;
    return this.api.put<TenantBranch>(`${this.resourcePath}/${id}`, rest, options);
  }

  /**
   * Not a route on this resource (R-105). Overridden to fail loudly at the
   * call site instead of issuing a 404 that looks like a missing record.
   */
  override toggleActive(): never {
    throw new Error('Tenant branches have no active state; there is no toggle-is-active route.');
  }

  /** Carries the current list filters so the file matches the screen. */
  override startExport(
    filters: TenantBranchListQuery = {},
  ): Observable<ExportJobDispatch | undefined> {
    return super.startExport(toBranchQueryRecord(filters));
  }
}

/**
 * The branch index query: `per_page` snake_case, the two whitelisted filters
 * camelCase — exactly what `TenantBranchFilter` implements. `createdBetween`,
 * `createdBy` and `updatedBy` are deliberately absent (B-004): the controller
 * accepts them but no filter method exists, so they would silently return the
 * unfiltered collection. `sortBy`/`sortDirection` are absent too — the branch
 * index has no sort parameter (A-001).
 */
function toBranchQueryRecord(
  query: TenantBranchListQuery,
  options: { omitTenantId?: boolean } = {},
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    ...(options.omitTenantId ? {} : { tenantId: query.tenantId }),
  };
}
