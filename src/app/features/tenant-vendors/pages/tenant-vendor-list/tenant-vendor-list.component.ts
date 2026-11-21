import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  input,
  OnInit,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendorListItem } from '@domain/models/tenant-vendor.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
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
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  TenantVendorFilters,
  TenantVendorListQuery,
  TENANT_VENDOR_FILTER_SPEC,
} from '../../models/tenant-vendor-filters.model';
import { TenantVendorsApiService } from '../../services/tenant-vendors-api.service';
import { TENANT_VENDOR_PERMISSIONS } from '../../tenant-vendors.permissions';
import {
  TENANT_VENDOR_SORTABLE_COLUMNS,
  tenantVendorColumns,
  tenantVendorStatusLabels,
  tenantVendorStatusVariant,
} from './tenant-vendor-list-view';

@Component({
  selector: 'app-tenant-vendor-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    HasPermissionDirective,
    ActionButtonComponent,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    UserInfoComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './tenant-vendor-list.component.html',
  styleUrl: './tenant-vendor-list.component.scss',
})
export class TenantVendorListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly tenantVendorsApi = inject(TenantVendorsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly tenantLookup = inject(TenantLookup);

  private list!: ListPageController<TenantVendorListItem, TenantVendorFilters>;
  readonly scopedTenantId = input<number | null>(null);
  readonly scopedTenantName = input<string | null>(null);
  readonly isScoped = computed(() => this.scopedTenantId() !== null);
  readonly scopeQueryParams = computed(() => {
    const tenantId = this.scopedTenantId();
    return tenantId ? { tenantId } : null;
  });

  readonly showPermission = TENANT_VENDOR_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: TenantVendorListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.showPermission)
      ? ['/tenant-vendors', row.id]
      : null;
  readonly createPermission = TENANT_VENDOR_PERMISSIONS.create;
  readonly sortableColumns = TENANT_VENDOR_SORTABLE_COLUMNS;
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
  readonly selectedTenantName = computed(() => this.scopedTenantName() ?? null);
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.createPermission)
      ? this.i18n.instant('tenantVendors.actions.create')
      : null,
  );
  readonly statusLabels = translatedComputed(() => tenantVendorStatusLabels(this.i18n));
  readonly statusVariant = tenantVendorStatusVariant;
  readonly columns = translatedComputed(() =>
    tenantVendorColumns(this.i18n, this.tenantLookup, { includeTenant: !this.isScoped() }),
  );
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => {
    const filters: FilterDefinition[] = [
      {
        key: 'status',
        label: this.i18n.instant('tenantVendors.filters.status'),
        options: [
          {
            label: this.i18n.instant('tenantVendors.status.pending'),
            value: TenantVendorStatus.PENDING,
          },
          {
            label: this.i18n.instant('tenantVendors.status.approved'),
            value: TenantVendorStatus.APPROVED,
          },
          {
            label: this.i18n.instant('tenantVendors.status.suspended'),
            value: TenantVendorStatus.SUSPENDED,
          },
          {
            label: this.i18n.instant('tenantVendors.status.rejected'),
            value: TenantVendorStatus.REJECTED,
          },
        ],
      },
      {
        kind: 'entity',
        key: 'vendorId',
        label: this.i18n.instant('tenantVendors.filters.vendor'),
        source: (query) => this.vendorsApi.listDropdown(query.search, query.per_page, query.page),
      },
    ];

    if (!this.isScoped()) {
      filters.splice(1, 0, {
        kind: 'entity',
        key: 'tenantId',
        label: this.i18n.instant('tenantVendors.filters.tenant'),
        source: tenantPicker(this.tenantsApi),
      });
    }

    return filters;
  });
  readonly sortDefinition = translatedComputed<FilterBarSortDefinition>(() => ({
    fieldLabel: this.i18n.instant('tenantVendors.list.sort.field'),
    directionLabel: this.i18n.instant('tenantVendors.list.sort.direction'),
    noneLabel: this.i18n.instant('tenantVendors.list.sort.none'),
    ascendingLabel: this.i18n.instant('tenantVendors.list.sort.asc'),
    descendingLabel: this.i18n.instant('tenantVendors.list.sort.desc'),
    options: [
      { value: 'id', label: this.i18n.instant('tenantVendors.list.sort.id') },
      { value: 'created_at', label: this.i18n.instant('tenantVendors.list.sort.createdAt') },
      { value: 'updated_at', label: this.i18n.instant('tenantVendors.list.sort.updatedAt') },
    ],
  }));

  ngOnInit(): void {
    this.list = new ListPageController<TenantVendorListItem, TenantVendorFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: TENANT_VENDOR_FILTER_SPEC,
        fetch: (query) => {
          const tenantId = this.scopedTenantId() ?? query.tenantId;
          return this.tenantVendorsApi.list({ ...query, tenantId } as TenantVendorListQuery);
        },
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

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  goToCreate(): void {
    const tenantId = this.scopedTenantId() ?? this.query().tenantId ?? null;
    void this.router.navigate(['/tenant-vendors/new'], {
      queryParams: { tenantId, lockTenant: this.isScoped() ? 1 : null },
    });
  }
}
