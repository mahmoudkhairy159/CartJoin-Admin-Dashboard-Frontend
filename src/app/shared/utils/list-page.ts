import { DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { QueryParamValue } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { Observable } from 'rxjs';
import {
  ListQuery,
  ListQuerySort,
  emptyPaginated,
  outOfRangePageParam,
  readListQuery,
} from './list-query';

/** Lifecycle of one server-side list page load. */
export type ListStatus = 'loading' | 'ready' | 'error';

export interface ListPageControllerConfig<T> {
  /** Performs the paginated request for a query read from the URL. */
  fetch: (query: ListQuery) => Observable<Paginated<T> | null | undefined>;
}

/**
 * The URL-driven list pipeline every feature list page shares: read the
 * `ListQuery` from the route query params, fetch through the feature API
 * service, expose loading/ready/error + page signals, reflect pager and sort
 * changes back into the URL, and recover from an out-of-range `?page=` by
 * navigating to `last_page`.
 *
 * Construct it from a component field initializer (an injection context), like
 * `createAsyncFormSubmit`:
 *
 * ```ts
 * private readonly list = new ListPageController<Role>({
 *   fetch: (query) => this.rolesApi.list(toRoleListQuery(query)),
 * });
 * ```
 *
 * Feature-specific concerns stay in the component: columns, filter
 * definitions, confirm dialogs, exports/imports. Components keep their own
 * `applyFilters`/`clearFilters` (the filter keys differ per resource) and
 * merge their params through {@link updateQueryParams}.
 */
export class ListPageController<T> {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly config: ListPageControllerConfig<T>;

  readonly query = signal<ListQuery>({});
  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<T> | null>(null);
  readonly errorMessage = signal('errors.generic');
  readonly sortState = computed<ListQuerySort | null>(() => this.query().sort ?? null);

  private recoveringPage = false;

  constructor(config: ListPageControllerConfig<T>) {
    this.config = config;

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const query = readListQuery(params);
      this.query.set(query);
      this.load(query);
    });
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.updateQueryParams({ page: event.page, per_page: event.per_page });
  }

  /**
   * Reflects the table's sort into the URL query (`sortBy`/`sortDirection`,
   * cleared on the third header click). Sorting restarts at page 1; the params
   * ride the list request forward-compatibly.
   */
  applySort(sort: ListQuerySort | null): void {
    this.updateQueryParams({
      sortBy: sort?.field ?? null,
      sortDirection: sort?.direction ?? null,
      page: 1,
    });
  }

  retry(): void {
    this.load(this.query());
  }

  /** Re-fetches with the current query after a mutation (delete, status flip…). */
  reload(): void {
    this.load(this.query());
  }

  /**
   * Merges a param patch into the current URL. `null` values clear the param;
   * the navigation replaces history so a filtered view stays shareable
   * without polluting the back stack.
   */
  updateQueryParams(params: Record<string, QueryParamValue | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private load(query: ListQuery): void {
    this.status.set('loading');
    this.config
      .fetch(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const nextPage = page ?? emptyPaginated<T>(query);
          if (this.recoverOutOfRangePage(nextPage)) {
            return;
          }
          this.recoveringPage = false;
          this.page.set(nextPage);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  private recoverOutOfRangePage(page: Paginated<T>): boolean {
    const targetPage = outOfRangePageParam(page, this.query().page);
    if (this.recoveringPage || targetPage === undefined) {
      return false;
    }

    this.recoveringPage = true;
    this.updateQueryParams({ page: targetPage });
    return true;
  }
}
