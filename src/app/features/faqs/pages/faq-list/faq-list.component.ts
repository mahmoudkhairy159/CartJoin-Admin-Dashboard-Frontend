import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  input,
  LOCALE_ID,
  OnInit,
  Signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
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
import { FaqListItem } from '@domain/models/faq.model';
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
import {
  FaqReorderDialogComponent,
  FaqReorderDialogData,
} from '../../components/faq-reorder-dialog/faq-reorder-dialog.component';
import { FAQ_PERMISSIONS } from '../../faqs.permissions';
import {
  FAQ_FILTER_SPEC,
  FAQ_SORTABLE_COLUMNS,
  FaqFilters,
  FaqListQuery,
} from '../../models/faq-filters.model';
import { FaqCategoriesApiService } from '../../services/faq-categories-api.service';
import { FaqsApiService } from '../../services/faqs-api.service';
import {
  faqListColumns,
  faqListFilters,
  faqSortDefinition,
  faqStatusLabels,
} from '../faq-list-view';

@Component({
  selector: 'app-faq-list',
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
  templateUrl: './faq-list.component.html',
  styleUrl: './faq-list.component.scss',
})
export class FaqListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(FaqsApiService);
  private readonly categoriesApi = inject(FaqCategoriesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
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

  /**
   * Set by an embedding tab (e.g. the FAQ category detail screen) to pin the
   * list to one parent. A pinned dimension drops its filter and its column, and
   * is forced onto every request so a stale query param cannot widen the scope.
   */
  readonly scopedCategoryId = input<number | null>(null);
  readonly scopedTenantId = input<number | null>(null);
  readonly isScoped = computed(
    () => this.scopedCategoryId() !== null || this.scopedTenantId() !== null,
  );

  readonly permissionsMap = FAQ_PERMISSIONS;

  private readonly actions = createResourceActions({
    i18nPrefix: 'faqs',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
    deleteBodyParams: (target) => ({ question: target.label ?? '' }),
  });

  private list!: ListPageController<FaqListItem, FaqFilters>;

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

  readonly isFiltered = computed(() => {
    if (!this.isScoped()) {
      return this.list.isFiltered();
    }
    // A pinned dimension is the scope, not a filter the user can clear.
    const current = this.query();
    return (
      Boolean(current.search) ||
      (this.scopedTenantId() === null && current.tenantId !== undefined) ||
      (this.scopedCategoryId() === null && current.faqCategoryId !== undefined) ||
      current.isActive !== undefined
    );
  });

  readonly selectedTenantId = computed(
    () => this.scopedTenantId() ?? this.query().tenantId ?? null,
  );

  /**
   * Reorder rewrites `sort_order` across the whole tenant, so it is never
   * offered from inside a category tab, where the visible rows are only a
   * subset of what would be reordered. The tenant itself is chosen in the
   * dialog, so no tenant filter is required here.
   */
  readonly canReorder = computed(() => this.scopedCategoryId() === null);
  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => faqStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => faqSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    faqListColumns(this.i18n, this.locale, {
      includeTenant: this.scopedTenantId() === null,
      includeCategory: this.scopedCategoryId() === null,
    }),
  );
  readonly filterDefinitions = translatedComputed(() =>
    faqListFilters(
      this.i18n,
      (query) => this.tenantsApi.listDropdown(query.search),
      (query) =>
        this.categoriesApi.dropdown({
          search: query.search,
          per_page: query.per_page,
          tenantId: this.selectedTenantId() ?? undefined,
        }),
      {
        includeTenant: this.scopedTenantId() === null,
        includeCategory: this.scopedCategoryId() === null,
      },
    ),
  );
  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () =>
    this.scopedListQuery(this.query()),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, FAQ_PERMISSIONS.create)
      ? this.i18n.instant('faqs.actions.create')
      : null,
  );

  /**
   * Built here, not in a field initializer: `ListPageController` fetches on its
   * first synchronous `queryParamMap` emission, which would run before the
   * `scoped*` inputs are bound and let an embedded tab load the whole list.
   */
  ngOnInit(): void {
    this.list = new ListPageController<FaqListItem, FaqFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(this.scopedListQuery(query)),
        filters: FAQ_FILTER_SPEC,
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
    void this.router.navigate(['/faqs/new'], {
      queryParams: { tenantId: this.selectedTenantId() },
    });
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: FaqListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, FAQ_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: FaqListItem): (string | number)[] {
    return ['/faqs', row.id];
  }

  editLink(row: FaqListItem): (string | number)[] {
    return ['/faqs', row.id, 'edit'];
  }

  confirmDelete(row: FaqListItem): void {
    this.actions.confirmDelete(
      { id: row.id, label: row.question, is_active: row.is_active },
      {
        onSuccess: () => this.list.reload(),
      },
    );
  }

  toggleActive(row: FaqListItem): void {
    this.actions.toggleActive(
      { id: row.id, label: row.question, is_active: row.is_active },
      {
        onSuccess: () => this.list.reload(),
      },
    );
  }

  tenantName(row: FaqListItem): string {
    return row.tenant_name || `#${row.tenant_id}`;
  }

  /**
   * Always opens. Reorder needs a tenant, but the dialog owns that choice — the
   * list's tenant filter is only a prefill, so an unfiltered list is a starting
   * point rather than a refusal.
   */
  openReorder(): void {
    this.dialog
      .open<FaqReorderDialogComponent, FaqReorderDialogData, boolean>(FaqReorderDialogComponent, {
        width: '960px',
        maxWidth: '95vw',
        autoFocus: 'dialog',
        data: {
          api: this.api,
          tenantId: this.selectedTenantId(),
          tenantSource: (query) => this.tenantsApi.listDropdown(query.search),
          categorySource: (query, tenantId) =>
            this.categoriesApi.dropdown({
              search: query.search,
              per_page: query.per_page,
              tenantId: tenantId ?? undefined,
            }),
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.toast.success('faqs.reorder.success');
          this.list.reload();
        }
      });
  }

  readonly sortableColumns = FAQ_SORTABLE_COLUMNS;

  /** Forces the pinned dimensions onto a query, overriding any URL filter. */
  private scopedListQuery(query: FaqListQuery): FaqListQuery {
    return {
      ...query,
      ...(this.scopedTenantId() !== null ? { tenantId: this.scopedTenantId() ?? undefined } : {}),
      ...(this.scopedCategoryId() !== null
        ? { faqCategoryId: this.scopedCategoryId() ?? undefined }
        : {}),
    };
  }
}
