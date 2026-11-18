import { Injector, inject } from '@angular/core';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import type { NoListFilters } from '@cartjoin/dashboard-core';
import {
  ListPageController as SharedListPageController,
  type ListPageControllerConfig,
  type ListPageControllerDependencies as SharedDependencies,
  type TenantScopeReader,
} from '@cartjoin/dashboard-core/list-page';

export type {
  ListStatus,
  ListPageControllerConfig,
  TenantScopeReader,
} from '@cartjoin/dashboard-core/list-page';

export interface ListPageControllerDependencies extends SharedDependencies {
  injector?: Injector;
  tenantScope?: TenantScopeReader;
}

/** Admin lists respect the cross-store selector while preserving any explicit parent scope. */
export class ListPageController<
  T,
  TFilters extends object = NoListFilters,
> extends SharedListPageController<T, TFilters> {
  constructor(
    config: ListPageControllerConfig<T, TFilters>,
    dependencies?: ListPageControllerDependencies,
  ) {
    const scope =
      dependencies?.tenantScope ??
      dependencies?.injector?.get(TenantScopeService) ??
      inject(TenantScopeService);
    super(config, dependencies, scope);
  }
}
