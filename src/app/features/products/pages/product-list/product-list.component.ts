import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { SavedViewsComponent, type SavedListView } from '@cartjoin/dashboard-core/saved-views';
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
  viewChild,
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
import { Product } from '@domain/models/product.model';
import { BrandsApiService } from '@features/brands/services/brands-api.service';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { MatDialog } from '@angular/material/dialog';
import { ListPageController } from '@shared/utils/list-page';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import {
  PRODUCT_FILTER_SPEC,
  PRODUCT_SORTABLE_COLUMNS,
  ProductFilters,
} from '../../models/product-filters.model';
import { ProductsApiService } from '../../services/products-api.service';
import {
  productColumns,
  productFilters,
  productSortDefinition,
  productStatusLabels,
  productStatusVariant,
  productTypeLabels,
} from '../product-list-view';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';

@Component({
  selector: 'app-product-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    UserInfoComponent,
    ListPageComponent,
    SavedViewsComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    FilterBarComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './product-list.component.html',
  styleUrl: './product-list.component.scss',
})
export class ProductListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(ProductsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly brandsApi = inject(BrandsApiService);
  private readonly categoriesApi = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly filterBar = viewChild(FilterBarComponent);

  readonly savedViewScope = computed(() => {
    const actor = this.session.admin();
    if (!actor) return null;
    const tenant = this.list.query().tenantId ?? 'all';
    return tenant ? `admin.products.${actor.id}.${tenant}` : null;
  });
  readonly savedViewLabels = translatedComputed(() => ({
    views: this.i18n.instant('savedViews.views'),
    name: this.i18n.instant('savedViews.name'),
    save: this.i18n.instant('savedViews.save'),
    remove: this.i18n.instant('savedViews.remove'),
    unavailable: this.i18n.instant('savedViews.unavailable'),
  }));
  readonly captureViewFilters = (): FilterBarQuery =>
    this.filterBar()?.captureQuery() ?? this.filterQuery();

  restoreView(view: SavedListView): void {
    this.filterBar()?.discardPendingSearch();
    const sort =
      view.sort && this.sortableColumns.some((field) => field === view.sort?.field)
        ? view.sort
        : null;
    this.list.applyFilters(view.filters, sort);
  }

  readonly permissionsMap = PRODUCT_PERMISSIONS;
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<Product, ProductFilters>;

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

  private readonly filterTenantId = computed(() => this.query().tenantId);
  private readonly tenantSource = translatedComputed(() => tenantPicker(this.tenantsApi));

  /** "All tenants" badge whenever no tenantId filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.filterTenantId() === undefined);

  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  readonly statusVariant = productStatusVariant;
  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => productSortDefinition(this.i18n));
  readonly columns = translatedComputed(() => productColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => {
    // Labels are cached by source and ID. Bind the tenant before the picker issues a lookup.
    const tenantId = this.filterTenantId();
    return productFilters(this.i18n, {
      tenant: this.tenantSource(),
      brand: ({ search, per_page }) => this.brandsApi.dropdown({ search, per_page, tenantId }),
      category: ({ search, per_page }) =>
        this.categoriesApi.dropdown({ search, per_page, tenantId }),
    });
  });
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, PRODUCT_PERMISSIONS.create)
      ? this.i18n.instant('products.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Product, ProductFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: PRODUCT_FILTER_SPEC,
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
    void this.router.navigate(['/products/new'], {
      queryParams: { tenantId: this.query().tenantId },
    });
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: Product): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, PRODUCT_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: Product): (string | number)[] {
    return ['/products', row.id];
  }

  editLink(row: Product): (string | number)[] {
    return ['/products', row.id, 'edit'];
  }

  /** Hard delete, no restore — the dialog copy says "permanently". */
  confirmDelete(row: Product): void {
    const data: ConfirmDialogData = {
      title: 'products.delete.title',
      body: 'products.delete.prompt',
      bodyParams: { name: row.name ?? `#${row.id}` },
      confirmLabel: 'products.actions.delete',
      destructive: true,
    };

    this.confirm.run(data, () => this.api.destroy(row.id), {
      success: 'products.delete.success',
      onSuccess: () => this.list.reload(),
      onError: (error) => {
        if (error.statusCode === 404) {
          this.toast.info('products.delete.notFound');
          this.list.reload();
          return true;
        }
        return false;
      },
    });
  }

  tenantLabel(row: Product): string {
    return row.tenant ? `${row.tenant.name} (${row.tenant.code})` : `#${row.tenant_id}`;
  }

  readonly sortableColumns = PRODUCT_SORTABLE_COLUMNS;
}
