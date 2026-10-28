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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SeoRedirect } from '@domain/models/seo.model';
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
import { PathPairComponent } from '@shared/components/path-cell/path-pair.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  SEO_PAGE_SIZE,
  SEO_PAGE_SIZE_OPTIONS,
  SeoRedirectFilters,
  SEO_REDIRECT_FILTER_SPEC,
  SeoRedirectListQuery,
} from '../../models/seo-filters.model';
import { SeoApiService } from '../../services/seo-api.service';
import {
  seoRedirectColumns,
  seoRedirectFilterDefinitions,
  seoRedirectTypeLabels,
  seoRedirectTypeVariant,
} from '../seo-list-view';

/**
 * Cross-tenant redirect oversight — `GET /seo/redirects`, read-only.
 *
 * What this screen deliberately does **not** have, because the guard does not:
 *
 * - **No create, edit, delete or toggle.** `Modules/Seo/routes/admin-api.php`
 *   declares three `Route::get` and nothing else; the route header and the
 *   controller docblock both say so in prose (`admin-api.php:9-14`,
 *   `SeoController.php:17-20`), and `config/acl.php:9-16` grants only two
 *   `*.show` keys. Every write control lives on `tenant-api`, a separate app.
 * - **No sort.** `SeoRedirectRepository::listGlobal()` paginates a fixed
 *   `latest()` builder (`SeoRedirectRepository.php:81-86`) and the controller
 *   never reads `sortBy`. `sortableColumns` is therefore never bound, so every
 *   header stays a disabled `mat-sort-header`. The consequence worth knowing:
 *   "highest `hit_count` first" — the obvious oversight query — is unreachable.
 * - **No export.** No `/export` route exists on this module's admin surface.
 *
 * `is_active` arrives as a **real boolean** here (`SeoRedirectResource.php:24`),
 * unlike the `0|1` tinyints everywhere else on the platform, so it is rendered
 * straight rather than through the shared converter.
 */
@Component({
  selector: 'app-seo-redirect-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    RouterLink,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    PathPairComponent,
    StatusChipComponent,
  ],
  templateUrl: './seo-redirect-list.component.html',
  styleUrl: './seo-redirect-list.component.scss',
})
export class SeoRedirectListComponent implements OnInit {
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
  readonly typeVariant = seoRedirectTypeVariant;

  private list!: ListPageController<SeoRedirect, SeoRedirectFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<SeoRedirect, SeoRedirectFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: SeoRedirectListQuery) => this.api.listRedirects(query),
        filters: SEO_REDIRECT_FILTER_SPEC,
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
    seoRedirectColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /**
   * The type chip's dictionary. Owned by the frontend rather than read from
   * the row's `type_label`, so the chip is consistent with the filter options;
   * the server label is an equivalent fallback (both localise, and both embed
   * the numeral).
   */
  readonly typeLabels = translatedComputed(() => seoRedirectTypeLabels(this.i18n));

  readonly statusLabels = translatedComputed<Readonly<Record<string | number, string>>>(() => ({
    1: this.i18n.instant('seo.status.active'),
    0: this.i18n.instant('seo.status.inactive'),
  }));

  /** A filter fixed by an embedding detail page is hidden — its control is dead. */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return seoRedirectFilterDefinitions(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` narrows the view (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: SeoRedirect): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  /**
   * The row's own label wins when present — it is already localised by
   * `SeoRedirectType::label()` against the `Accept-Language` the locale
   * interceptor sends — falling back to this app's dictionary.
   *
   * Either way it is rendered **alone**: the copy embeds the numeral
   * ("Moved Permanently (301)"), so a `301` badge beside it would read twice.
   */
  typeLabel(row: SeoRedirect): string {
    if (row.type === null) {
      return this.i18n.instant('seo.emptyValue');
    }
    return row.type_label || this.typeLabels()[row.type] || String(row.type);
  }

  /** Real boolean → the chip's `1|0` polarity input. No `0|1` converter runs. */
  activeValue(row: SeoRedirect): 1 | 0 {
    return row.is_active ? 1 : 0;
  }

  /** `/seo/redirects/:id` — the only navigation this screen offers. */
  /** Whole-row destination for the shared data table; mirrors the row's View link. */
  readonly rowLinkFor = (row: SeoRedirect): readonly string[] => this.detailLink(row);

  detailLink(row: SeoRedirect): readonly string[] {
    return ['/seo/redirects', String(row.id)];
  }

  emptyValue(): string {
    return this.i18n.instant('seo.emptyValue');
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
