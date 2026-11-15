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
} from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';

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
import { SearchQueryLogApiService } from '../../services/search-query-log-api.service';
import {
  SearchFilterChip,
  TopQueryRow,
  searchFilterChips,
  searchQueryLogColumns,
  searchQueryLogFilters,
  topQueriesOnPage,
} from '../search-query-log-list-view';

/**
 * What shoppers searched for, per tenant, with result counts — one route, one
 * read-only screen, and nothing invented around it.
 *
 * What this screen deliberately does **not** have, because the endpoint does
 * not:
 *
 * - **No export.** The Search module has exactly one admin route.
 * - **No aggregate or top-terms view.** The one client-side summary below is
 *   labelled as page-scoped everywhere it appears, precisely so it is never
 *   mistaken for a platform ranking.
 * - **No "searches by customer".** The table carries no user id at all —
 *   privacy by omission — so that view cannot exist.
 * - **No sort control.** `getQueryLog()` paginates a fixed `latest()` builder.
 * - **No search box.** The controller does read a `search` key, but the
 *   feature's declared filter set is `tenantId` / `zeroResultsOnly` /
 *   `dateRange`, so the box is switched off rather than left as a control the
 *   list params never send (SEARCH-OPEN-1).
 *
 * `query` and the decoded `filters` are untrusted shopper input: both render
 * through Angular interpolation inside `<bdi dir="auto">`, never `innerHTML`.
 */
@Component({
  selector: 'app-search-query-log-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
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
