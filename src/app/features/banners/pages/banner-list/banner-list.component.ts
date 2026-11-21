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
import { Banner } from '@domain/models/banner.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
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
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { createResourceActions } from '@shared/utils/resource-actions';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { BANNER_PERMISSIONS } from '../../banners.permissions';
import {
  BANNER_FILTER_SPEC,
  BANNER_SORTABLE_COLUMNS,
  BannerFilters,
} from '../../models/banner-filters.model';
import { BannersApiService } from '../../services/banners-api.service';
import {
  bannerColumns,
  bannerFilters,
  bannerModerationFlag,
  bannerPlacementLabels,
  bannerSortDefinition,
  bannerStatusLabels,
  bannerTitle,
} from '../banner-list-view';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';

@Component({
  selector: 'app-banner-list',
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
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './banner-list.component.html',
  styleUrl: './banner-list.component.scss',
})
export class BannerListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(BannersApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = BANNER_PERMISSIONS;
  private readonly actions = createResourceActions({
    i18nPrefix: 'banners',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
  });

  private list!: ListPageController<Banner, BannerFilters>;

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
  readonly moderationFlag = bannerModerationFlag;
  readonly statusLabels = translatedComputed(() => bannerStatusLabels(this.i18n));
  readonly placementLabels = translatedComputed(() => bannerPlacementLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => bannerSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    bannerColumns(this.i18n, this.locale, this.tenantLookup),
  );
  readonly filterDefinitions = translatedComputed(() =>
    bannerFilters(this.i18n, tenantPicker(this.tenantsApi)),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, BANNER_PERMISSIONS.create)
      ? this.i18n.instant('banners.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Banner, BannerFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: BANNER_FILTER_SPEC,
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
    void this.router.navigate(['/banners/new'], {
      queryParams: { tenantId: this.query().tenantId },
    });
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: Banner): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, BANNER_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: Banner): (string | number)[] {
    return ['/banners', row.id];
  }

  editLink(row: Banner): (string | number)[] {
    return ['/banners', row.id, 'edit'];
  }

  placementLabel(row: Banner): string {
    return this.placementLabels()[row.placement];
  }

  title(record: Banner): string | null {
    return bannerTitle(record, this.i18n.language());
  }

  private actionTarget(row: Banner) {
    return { id: row.id, label: this.title(row), is_active: this.moderationFlag(row) };
  }

  confirmDelete(row: Banner): void {
    this.actions.confirmDelete(this.actionTarget(row), {
      onSuccess: () => this.list.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  toggleActive(row: Banner): void {
    this.actions.toggleActive(this.actionTarget(row), {
      onSuccess: () => this.list.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  readonly sortableColumns = BANNER_SORTABLE_COLUMNS;

  private handleMutationNotFound(error: { statusCode: number }): boolean {
    if (error.statusCode === 404) {
      this.toast.info('banners.delete.notFound');
      this.list.reload();
      return true;
    }
    return false;
  }
}
