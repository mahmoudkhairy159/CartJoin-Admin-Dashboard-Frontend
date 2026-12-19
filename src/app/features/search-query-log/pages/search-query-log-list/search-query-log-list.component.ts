import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  signal,
} from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';

import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { SEARCH_QUERY_LOG_PERMISSIONS } from '../../search-query-log.permissions';
import {
  SEARCH_QUERY_LOG_FILTER_SPEC,
  SEARCH_QUERY_LOG_PAGE_SIZE,
  SEARCH_QUERY_LOG_PAGE_SIZE_OPTIONS,
  SEARCH_QUERY_LOG_TOP_QUERIES,
  SearchQueryLogFilters,
  SearchQueryLogListQuery,
} from '../../models/search-query-log-filters.model';
import {
  SearchAnalytics,
  SearchQueryLogApiService,
} from '../../services/search-query-log-api.service';
import {
  SearchFilterChip,
  TopQueryRow,
  searchFilterChips,
  searchQueryLogColumns,
  searchQueryLogFilters,
  topQueriesOnPage,
} from '../search-query-log-list-view';

@Component({
  selector: 'app-search-query-log-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HasPermissionDirective,
    RouterLink,
    BidiTranslateComponent,
    TranslatePipe,
    MatTooltipModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './search-query-log-list.component.html',
  styleUrl: './search-query-log-list.component.scss',
})
export class SearchQueryLogListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(SearchQueryLogApiService);
  readonly analytics = signal<SearchAnalytics | undefined>(undefined);
  readonly analyticsLoading = signal(false);
  readonly analyticsError = signal(false);
  readonly analyticsExportQueued = signal(false);
  readonly analyticsExportPermission = 'reports.export' as const;

  queueAnalyticsExport(from: string, to: string): void {
    this.analyticsExportQueued.set(false);
    this.analyticsError.set(false);
    this.analyticsLoading.set(true);
    const params: Record<string, string | number> = {};
    if (from || to) {
      params['from'] = from;
      params['to'] = to;
    }
    const tenant = Number(this.filterQuery()['tenantId']);
    if (Number.isSafeInteger(tenant) && tenant > 0) {
      params['tenantId'] = tenant;
    }
    this.api
      .exportAnalytics(params)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.analyticsLoading.set(false)),
      )
      .subscribe({
        next: (result) => this.analyticsExportQueued.set(Boolean(result?.job_id)),
        error: () => this.analyticsError.set(true),
      });
  }

  loadAnalytics(from: string, to: string, source: string): void {
    this.analytics.set(undefined);
    this.analyticsError.set(false);
    this.analyticsLoading.set(true);
    const params: Record<string, string | number> = {};
    if (from || to) {
      params['from'] = from;
      params['to'] = to;
    }
    if (source) {
      params['source'] = source;
    }
    const tenant = Number(this.filterQuery()['tenantId']);
    if (Number.isSafeInteger(tenant) && tenant > 0) {
      params['tenantId'] = tenant;
    }
    this.api
      .analytics(params)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.analyticsLoading.set(false)),
      )
      .subscribe({
        next: (report) => this.analytics.set(report),
        error: () => this.analyticsError.set(true),
      });
  }

  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = SEARCH_QUERY_LOG_PERMISSIONS;
  readonly pageSizeOptions = SEARCH_QUERY_LOG_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = SEARCH_QUERY_LOG_PAGE_SIZE;
  readonly topQueryLimit = SEARCH_QUERY_LOG_TOP_QUERIES;

  private list!: ListPageController<SearchQueryLog, SearchQueryLogFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<SearchQueryLog, SearchQueryLogFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: SearchQueryLogListQuery) => this.api.listRecords(query),
        filters: SEARCH_QUERY_LOG_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly columns = translatedComputed(() =>
    searchQueryLogColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /**
   * A filter whose key is fixed by an embedding detail page is hidden: the
   * parent scope is immutable, so its control would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return searchQueryLogFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  readonly zeroResultsActive = computed(() => this.query().zeroResultsOnly !== undefined);

  /** A parent detail page's scope is immutable, so its control is not offered. */
  readonly zeroResultsIsFixed = computed(
    () => this.relatedScope !== null && 'zeroResultsOnly' in (this.relatedScope ?? {}),
  );

  /**
   * **Page-scoped, computed in the browser.** There is no aggregate endpoint,
   * so this counts only the rows the current page returned. Every string that
   * renders it says so.
   */
  readonly topQueries = computed<readonly TopQueryRow[]>(() =>
    topQueriesOnPage(this.page()?.items ?? [], this.topQueryLimit),
  );

  readonly topQueriesRowCount = computed(() => this.page()?.items.length ?? 0);

  tenantName(row: SearchQueryLog): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  /** Tolerates any `filters_json` shape; an empty result renders as a dash. */
  filterChips(row: SearchQueryLog): readonly SearchFilterChip[] {
    return searchFilterChips(this.i18n, row.filters);
  }

  emptyValue(): string {
    return this.i18n.instant('searchQueryLog.emptyValue');
  }

  /**
   * `$request->boolean('zeroResultsOnly')` — a presence flag carried as `1`.
   * Toggled from the toolbar rather than typed into the popover: the
   * zero-result view is the reason this screen exists.
   */
  toggleZeroResults(): void {
    this.list.updateQueryParams({
      zeroResultsOnly: this.zeroResultsActive() ? null : 1,
      page: 1,
    });
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }
}
