import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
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
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { Category } from '@domain/models/category.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonComponent,
  SyncExportButtonApi,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { syncExportButtonApi } from '@shared/utils/crud-adapters';
import { ListPageController } from '@shared/utils/list-page';
import { createResourceActions } from '@shared/utils/resource-actions';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { CATEGORY_PERMISSIONS } from '../../categories.permissions';
import {
  CATEGORY_FILTER_SPEC,
  CATEGORY_SORTABLE_COLUMNS,
  CategoryFilters,
} from '../../models/category-filters.model';
import { CategoriesApiService } from '../../services/categories-api.service';
import {
  categoryListColumns,
  categoryListFilters,
  categoryParentFilterSource,
  categorySortDefinition,
  categoryStatusLabels,
} from '../category-list-view';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';

@Component({
  selector: 'app-category-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    UserInfoComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './category-list.component.html',
  styleUrl: './category-list.component.scss',
})
export class CategoryListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(CategoriesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly tenantLookup = inject(TenantLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = CATEGORY_PERMISSIONS;

  private readonly actions = createResourceActions({
    i18nPrefix: 'categories',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
  });

  private list!: ListPageController<Category, CategoryFilters>;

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

  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => categoryStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => categorySortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    categoryListColumns(this.i18n, this.locale, this.tenantLookup, { includeTenant: true }),
  );
  readonly filterDefinitions = translatedComputed(() =>
    categoryListFilters(
      this.i18n,
      (query) => this.tenantsApi.listDropdown(query.search),
      categoryParentFilterSource(this.api, () => this.query().tenantId),
    ),
  );
  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.query());
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, CATEGORY_PERMISSIONS.create)
      ? this.i18n.instant('categories.actions.create')
      : null,
  );

  /** The parent filter must follow the tenant filter (same-tenant parents). */
  readonly parentReloadToken = computed(() => this.query().tenantId);

  ngOnInit(): void {
    this.list = new ListPageController<Category, CategoryFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: CATEGORY_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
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

  create(): void {
    void this.router.navigate(['/categories/new'], {
      queryParams: { tenantId: this.query().tenantId },
    });
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: Category): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, CATEGORY_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: Category): (string | number)[] {
    return ['/categories', row.id];
  }

  editLink(row: Category): (string | number)[] {
    return ['/categories', row.id, 'edit'];
  }

  confirmDelete(row: Category): void {
    this.actions.confirmDelete(
      { id: row.id, label: row.name, is_active: row.is_active },
      {
        onSuccess: () => this.list.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  toggleActive(row: Category): void {
    this.actions.toggleActive(
      { id: row.id, label: row.name, is_active: row.is_active },
      {
        onSuccess: () => this.list.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  readonly sortableColumns = CATEGORY_SORTABLE_COLUMNS;

  tenantName(row: Category): string {
    return (
      row.tenant?.name?.trim() || this.tenantLookup.nameFor(row.tenant_id) || `#${row.tenant_id}`
    );
  }

  private handleMutationNotFound(error: { statusCode: number }): boolean {
    if (error.statusCode === 404) {
      this.toast.info('categories.delete.notFound');
      this.list.reload();
      return true;
    }
    return false;
  }
}
