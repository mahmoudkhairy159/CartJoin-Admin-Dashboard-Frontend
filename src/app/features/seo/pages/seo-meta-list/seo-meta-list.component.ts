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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SeoMeta } from '@domain/models/seo.model';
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
import { PathCellComponent } from '@shared/components/path-cell/path-cell.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  SEO_META_FILTER_SPEC,
  SEO_PAGE_SIZE,
  SEO_PAGE_SIZE_OPTIONS,
  SeoMetaFilters,
  SeoMetaListQuery,
} from '../../models/seo-filters.model';
import { SeoApiService } from '../../services/seo-api.service';
import { seoMetaHasMore, seoMetaTotalIsKnown } from '../../services/seo-meta-page.adapter';
import { seoEntityTypeLabels, seoMetaColumns, seoMetaFilterDefinitions } from '../seo-list-view';

/**
 * Cross-tenant meta-override oversight — `GET /seo/meta`, read-only.
 *
 * Read-only for the same three reasons as the redirects screen, and with one
 * extra absence: **there is no `GET /seo/meta/{id}`**, so no row links
 * anywhere. Everything the API exposes is already in the row.
 *
 * ## Why the footer is "load more" and not a pager
 *
 * `metaIndex()` nests `SeoMetaResource::collection($paginator)` inside
 * `successResponse()` (`SeoController.php:69-72`) instead of passing a
 * `…Collection` class the way `redirectIndex()` does (`:42-45`), so the
 * response is a **bare array with no pagination metadata**. The backend still
 * paginates internally (`SeoMetaOverrideRepository.php:201-206`), so `?page=2`
 * really does return page two — the client simply cannot know `total` or
 * `last_page`.
 *
 * `ListPageController` is reused **unchanged** rather than forked: it owns the
 * URL round-trip, the filter spec, request cancellation and the retry path,
 * none of which the envelope affects. Only the page *shape* is adapted, once,
 * in `seo-meta-page.adapter.ts`, which reports `last_page = current_page + 1`
 * when a full page came back ("there may be more") and `total` as an explicit
 * sentinel that this screen never renders. Two consequences are handled here:
 *
 * - the card shows no count and the table shows no numbered pager
 *   (`showPaginator` is off) — a fabricated total would be worse than none;
 * - an **empty page beyond the end** (`?page=99`) is indistinguishable from
 *   "no data" in the payload, so it gets its own state with a "back to first
 *   page" action instead of an empty state that implies the list is empty.
 *
 * All of this disappears the day a `SeoMetaCollection` lands; the adapter
 * detects that and the service warns in development.
 */
@Component({
  selector: 'app-seo-meta-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    PathCellComponent,
    StatusChipComponent,
  ],
  templateUrl: './seo-meta-list.component.html',
  styleUrl: './seo-meta-list.component.scss',
})
export class SeoMetaListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(SeoApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly pageSizeOptions = SEO_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = SEO_PAGE_SIZE;

  private list!: ListPageController<SeoMeta, SeoMetaFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<SeoMeta, SeoMetaFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: SeoMetaListQuery) => this.api.listMeta(query),
        filters: SEO_META_FILTER_SPEC,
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
    seoMetaColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /** Keyed by the response's **slug**, not by the int the filter takes. */
  readonly entityTypeLabels = translatedComputed(() => seoEntityTypeLabels(this.i18n));

  readonly noindexLabels = translatedComputed<Readonly<Record<string | number, string>>>(() => ({
    1: this.i18n.instant('seo.meta.noindex.on'),
    0: this.i18n.instant('seo.meta.noindex.off'),
  }));

  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return seoMetaFilterDefinitions(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
    }).filter((filter) => !(filter.key in scoped));
  });

  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  readonly currentPage = computed(() => this.page()?.pagination.current_page ?? 1);

  /** Only ever true once the backend starts sending a real pagination block. */
  readonly hasTotal = computed(() => seoMetaTotalIsKnown(this.page()));

  /** `null` suppresses the card's "(n)" count while the total is unknowable. */
  readonly rowCount = computed(() => (this.hasTotal() ? this.page()!.pagination.total : null));

  readonly hasMore = computed(() => seoMetaHasMore(this.page()));

  readonly hasPrevious = computed(() => this.currentPage() > 1);

  /**
   * An empty page that is not page one. Without `last_page` this is the only
   * evidence that the operator paged past the end, and it must not be shown as
   * "there is no data" — the earlier pages plainly had some.
   */
  readonly isBeyondEnd = computed(
    () => (this.page()?.items.length ?? 0) === 0 && this.currentPage() > 1,
  );

  tenantName(row: SeoMeta): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  /**
   * `entity_type` is the slug. The row's own `entity_type_label` is already
   * localised server-side and wins; this app's dictionary is the fallback so
   * the chip matches the filter's wording.
   */
  entityTypeLabel(row: SeoMeta): string {
    if (row.entity_type === null) {
      return this.i18n.instant('seo.emptyValue');
    }
    return row.entity_type_label || this.entityTypeLabels()[row.entity_type] || row.entity_type;
  }

  /** Real boolean in this resource; no `0|1` conversion is applied. */
  noindexValue(row: SeoMeta): 1 | 0 {
    return row.noindex ? 1 : 0;
  }

  /**
   * `noindex = true` is the reviewable condition — a page the tenant has told
   * search engines to drop — so it is the one that carries the warning colour.
   */
  noindexVariant(row: SeoMeta): 'danger' | 'neutral' {
    return row.noindex ? 'danger' : 'neutral';
  }

  emptyValue(): string {
    return this.i18n.instant('seo.emptyValue');
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  /** Forward/back stepping, in place of a pager that cannot be built. */
  nextPage(): void {
    this.list.updateQueryParams({ page: this.currentPage() + 1 });
  }

  previousPage(): void {
    this.list.updateQueryParams({ page: Math.max(1, this.currentPage() - 1) });
  }

  /** The recovery offered when a page beyond the end comes back empty. */
  firstPage(): void {
    this.list.updateQueryParams({ page: 1 });
  }
}
