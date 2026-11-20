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
import { NavigationMenu } from '@domain/models/cms.model';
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
import { NAVIGATION_MENU_PERMISSIONS } from '../../cms-moderation.permissions';
import {
  CMS_PAGE_SIZE,
  CMS_PAGE_SIZE_OPTIONS,
  CMS_SORTABLE_COLUMNS,
  NAVIGATION_MENU_FILTER_SPEC,
  NavigationMenuFilters,
} from '../../models/cms-filters.model';
import { NavigationMenusApiService } from '../../services/navigation-menus-api.service';
import {
  activeStatusLabels,
  cmsSortDefinition,
  navigationMenuColumns,
  navigationMenuFilters,
} from '../cms-list-view';

/**
 * Cross-tenant list of tenant-authored navigation menus, for moderation.
 *
 * Read + moderate only, like its two siblings: there is no create/update/delete
 * route, no `/reorder`, and no navigation-item CRUD anywhere on this guard.
 *
 * The one thing this screen must *not* borrow from the detail page is the
 * resolved link destination — see the `link_target` comment in the template and
 * in `navigationMenuColumns()`.
 */
@Component({
  selector: 'app-navigation-menu-list',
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
  templateUrl: './navigation-menu-list.component.html',
  styleUrl: '../cms-list.scss',
})
export class NavigationMenuListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(NavigationMenusApiService);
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

  readonly permissions = NAVIGATION_MENU_PERMISSIONS;
  readonly pageSizeOptions = CMS_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = CMS_PAGE_SIZE;
  readonly sortableColumns = CMS_SORTABLE_COLUMNS;

  private readonly moderation = createCmsModerationAction(
    (id, reason) => this.api.moderate(id, reason),
    (id, reason) => this.api.release(id, reason),
  );
  readonly moderatingId = this.moderation.moderatingId;

  private list!: ListPageController<NavigationMenu, NavigationMenuFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<NavigationMenu, NavigationMenuFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: NAVIGATION_MENU_FILTER_SPEC,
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
    navigationMenuColumns(this.i18n, this.locale, this.tenantLookup),
  );
  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => cmsSortDefinition(this.i18n));

  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return navigationMenuFilters(this.i18n, (query) =>
      this.tenantsApi.listDropdown(query.search),
    ).filter((filter) => !(filter.key in scoped));
  });

  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: NavigationMenu): (string | number)[] | null =>
    this.permissionService.has(this.session.admin()?.role, NAVIGATION_MENU_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: NavigationMenu): (string | number)[] {
    return ['/cms/navigation-menus', row.id];
  }

  tenantName(row: NavigationMenu): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  /** The controller's `if ($menu->is_active)` makes this a no-op when already off. */
  canModerate(row: NavigationMenu): boolean {
    return row.is_active === 1;
  }

  confirmModerate(row: NavigationMenu): void {
    this.moderation.confirmModerate(
      'menu',
      { id: row.id, label: row.name },
      {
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

  private handleModerateNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.toast.info('cms.menus.moderate.notFound');
      this.list.reload();
      return true;
    }
    return false;
  }
}
