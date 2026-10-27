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
import { FaqCategoryListItem } from '@domain/models/faq.model';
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
import { createResourceActions, ResourceActionTarget } from '@shared/utils/resource-actions';
import { FAQ_CATEGORY_PERMISSIONS } from '../../faq-categories.permissions';
import {
  FAQ_CATEGORY_FILTER_SPEC,
  FAQ_CATEGORY_SORTABLE_COLUMNS,
  FaqCategoryFilters,
} from '../../models/faq-category-filters.model';
import { FaqCategoriesApiService } from '../../services/faq-categories-api.service';
import {
  faqCategoryColumns,
  faqCategoryFilters,
  faqCategorySortDefinition,
  faqCategoryStatusLabels,
} from '../faq-category-list-view';

/** Delete prompts interpolate the FAQ count alongside the name. */
interface FaqCategoryActionTarget extends ResourceActionTarget {
  count: number;
}

@Component({
  selector: 'app-faq-category-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
  templateUrl: './faq-category-list.component.html',
  styleUrl: './faq-category-list.component.scss',
})
export class FaqCategoryListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(FaqCategoriesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissionsMap = FAQ_CATEGORY_PERMISSIONS;

  private readonly actions = createResourceActions<FaqCategoryActionTarget>({
    i18nPrefix: 'faqCategories',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
    deleteBodyParams: (target) => ({ name: target.label ?? '', count: target.count }),
  });

  private list!: ListPageController<FaqCategoryListItem, FaqCategoryFilters>;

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

  readonly isFiltered = computed(() => this.list.isFiltered());
  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => faqCategoryStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => faqCategorySortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    faqCategoryColumns(this.i18n, this.locale, { includeTenant: true }),
  );
  readonly filterDefinitions = translatedComputed(() =>
    faqCategoryFilters(this.i18n, (query) => this.tenantsApi.listDropdown(query.search), {
      includeTenant: true,
    }),
  );
  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.query());
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, FAQ_CATEGORY_PERMISSIONS.create)
      ? this.i18n.instant('faqCategories.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<FaqCategoryListItem, FaqCategoryFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: FAQ_CATEGORY_FILTER_SPEC,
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
    void this.router.navigate(['/faq-categories/new'], {
      queryParams: { tenantId: this.query().tenantId },
    });
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: FaqCategoryListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, FAQ_CATEGORY_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: FaqCategoryListItem): (string | number)[] {
    return ['/faq-categories', row.id];
  }

  editLink(row: FaqCategoryListItem): (string | number)[] {
    return ['/faq-categories', row.id, 'edit'];
  }

  private actionTarget(row: FaqCategoryListItem): FaqCategoryActionTarget {
    return { id: row.id, label: row.name, is_active: row.is_active, count: row.faqs_count ?? 0 };
  }

  confirmDelete(row: FaqCategoryListItem): void {
    this.actions.confirmDelete(this.actionTarget(row), { onSuccess: () => this.list.reload() });
  }

  toggleActive(row: FaqCategoryListItem): void {
    this.actions.toggleActive(this.actionTarget(row), { onSuccess: () => this.list.reload() });
  }

  tenantName(row: FaqCategoryListItem): string {
    return row.tenant_name || `#${row.tenant_id}`;
  }

  readonly sortableColumns = FAQ_CATEGORY_SORTABLE_COLUMNS;
}
