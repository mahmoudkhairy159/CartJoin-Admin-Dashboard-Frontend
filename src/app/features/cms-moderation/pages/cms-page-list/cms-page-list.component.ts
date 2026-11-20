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
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage } from '@domain/models/cms.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { createCmsModerationAction } from '../../cms-moderation.actions';
import { CMS_PAGE_PERMISSIONS } from '../../cms-moderation.permissions';
import {
  CMS_PAGE_FILTER_SPEC,
  CMS_PAGE_SIZE,
  CMS_PAGE_SIZE_OPTIONS,
  CMS_SORTABLE_COLUMNS,
  CmsPageFilters,
} from '../../models/cms-filters.model';
import { CmsPagesApiService } from '../../services/cms-pages-api.service';
import {
  cmsPageColumns,
  cmsPageFilters,
  cmsPageStatusLabels,
  cmsPageStatusVariant,
  cmsSortDefinition,
} from '../cms-list-view';

/**
 * Cross-tenant list of tenant-authored CMS pages, for moderation.
 *
 * What this screen deliberately does **not** have, because the guard does not:
 *
 * - **No create, edit or delete.** `Modules/Cms/routes/admin-api.php:13-16`
 *   says it in the route file itself; `config/acl.php:4-7` repeats it. Only
 *   `cms-pages.show` and `cms-pages.moderate` exist.
 * - **No publish, no status select, no reorder, no translations editor.** All
 *   four would need a write route. There is none on this guard.
 * - **No export or import.** Neither endpoint exists for this module.
 * - **No `link_target`-style resolved column** (that is the menus list's trap).
 *
 * What it does have is one action — `moderate` — behind a destructive confirm
 * dialog, and it re-fetches afterwards rather than flipping local state,
 * because the response carries no entity (Constraint 4).
 */
@Component({
  selector: 'app-cms-page-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './cms-page-list.component.html',
  styleUrl: '../cms-list.scss',
})
export class CmsPageListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(CmsPagesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly tenantLookup = inject(TenantLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly permissions = CMS_PAGE_PERMISSIONS;
  readonly pageSizeOptions = CMS_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = CMS_PAGE_SIZE;
  readonly sortableColumns = CMS_SORTABLE_COLUMNS;
  readonly statusVariant = cmsPageStatusVariant;

  private readonly moderation = createCmsModerationAction(
    (id, reason) => this.api.moderate(id, reason),
    (id, reason) => this.api.release(id, reason),
  );
  readonly moderatingId = this.moderation.moderatingId;

  private list!: ListPageController<CmsPage, CmsPageFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<CmsPage, CmsPageFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: CMS_PAGE_FILTER_SPEC,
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
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly columns = translatedComputed(() =>
    cmsPageColumns(this.i18n, this.locale, this.tenantLookup),
  );
  readonly statusLabels = translatedComputed(() => cmsPageStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => cmsSortDefinition(this.i18n));

  /** A filter fixed by an embedding parent is hidden — its control would be dead. */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return cmsPageFilters(this.i18n, (query) => this.tenantsApi.listDropdown(query.search)).filter(
      (filter) => !(filter.key in scoped),
    );
  });

  /** "All tenants" badge whenever no `tenantId` narrows the list (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: CmsPage): (string | number)[] | null =>
    this.permissionService.has(this.session.admin()?.role, CMS_PAGE_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: CmsPage): (string | number)[] {
    return ['/cms/pages', row.id];
  }

  /**
   * `tenant` is eager-loaded but never serialised (Constraint 6), so the cached
   * dropdown projection is the only name source; an unknown id degrades to
   * `#<id>` rather than to an empty cell.
   */
  tenantName(row: CmsPage): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  /** Courtesy only — moderating an archived page is an idempotent no-op success. */
  canModerate(row: CmsPage): boolean {
    return row.status !== CmsPageStatus.ARCHIVED;
  }

  confirmModerate(row: CmsPage): void {
    this.moderation.confirmModerate(
      'page',
      { id: row.id, label: row.title },
      {
        // Re-fetch, never an optimistic flip: the response is message-only.
        onSuccess: () => this.list.reload(),
        onError: (error) => this.handleModerateNotFound(error),
      },
    );
  }

  emptyValue(): string {
    return this.i18n.instant('cms.emptyValue');
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | FilterBarSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  /** 404 is "the row went away", never a session error (CLAUDE.md hard rule 3). */
  private handleModerateNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.toast.info('cms.pages.moderate.notFound');
      this.list.reload();
      return true;
    }
    return false;
  }
}
