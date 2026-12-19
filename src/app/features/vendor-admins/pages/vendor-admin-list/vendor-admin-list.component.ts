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
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, map, of } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { VendorAdminListItem } from '@domain/models/vendor-admin.model';
import { VendorRolesApiService } from '@features/vendor-roles/services/vendor-roles-api.service';
import { vendorRoleOptions } from '@features/vendor-roles/vendor-role-label';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectQuery,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
import { exportButtonApi } from '@shared/utils/crud-adapters';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { ListPageController } from '@shared/utils/list-page';
import { emptyPaginated } from '@shared/utils/list-query';
import {
  VendorAdminFilters,
  VendorAdminListQuery,
  VENDOR_ADMIN_FILTER_SPEC,
} from '../../models/vendor-admin-filters.model';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VENDOR_ADMIN_PERMISSIONS } from '../../vendor-admins.permissions';
import { createVendorAdminActions } from '../../vendor-admin-actions';
import {
  VENDOR_ADMIN_SORTABLE_COLUMNS,
  vendorAdminActiveLabels,
  vendorAdminColumns,
} from './vendor-admin-list-view';

@Component({
  selector: 'app-vendor-admin-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    HasPermissionDirective,
    ActionButtonComponent,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  templateUrl: './vendor-admin-list.component.html',
  styleUrl: './vendor-admin-list.component.scss',
})
export class VendorAdminListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly adminsApi = inject(VendorAdminsApiService);
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly actions = createVendorAdminActions(this.adminsApi);

  private list!: ListPageController<VendorAdminListItem, VendorAdminFilters>;
  readonly scopedVendorId = input<number | null>(null);
  readonly isScoped = computed(() => this.scopedVendorId() !== null);
  readonly scopeQueryParams = computed(() => {
    const vendorId = this.scopedVendorId();
    return vendorId ? { vendorId } : null;
  });
  readonly showPermission = VENDOR_ADMIN_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: VendorAdminListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.showPermission)
      ? ['/vendor-admins', row.id]
      : null;
  readonly createPermission = VENDOR_ADMIN_PERMISSIONS.create;
  readonly updatePermission = VENDOR_ADMIN_PERMISSIONS.update;
  readonly destroyPermission = VENDOR_ADMIN_PERMISSIONS.destroy;
  readonly exportPermission = VENDOR_ADMIN_PERMISSIONS.export;
  readonly exportApi = exportButtonApi(this.adminsApi, () => this.list.query());
  readonly sortableColumns = VENDOR_ADMIN_SORTABLE_COLUMNS;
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
    if (this.relatedScope) return this.list.isFiltered();
    const query = this.query();
    const vendorId = this.scopedVendorId() ?? query.vendorId;
    return Boolean(
      query.search ||
      (vendorId && query.roleId !== undefined) ||
      query.isActive !== undefined ||
      query.isOwner !== undefined ||
      (!this.isScoped() && query.vendorId !== undefined),
    );
  });
  readonly vendorSource: EntitySelectSource = (query) =>
    this.vendorsApi.listDropdown(query.search, query.per_page, query.page);
  readonly roleSource: EntitySelectSource = (query) => this.loadRoleOptions(query);
  readonly activeLabels = translatedComputed(() => vendorAdminActiveLabels(this.i18n));
  readonly ownerLabels = translatedComputed<Readonly<Record<0 | 1, string>>>(() => ({
    0: this.i18n.instant('vendorAdmins.status.staff'),
    1: this.i18n.instant('vendorAdmins.status.owner'),
  }));
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => {
    const vendorId = this.scopedVendorId() ?? this.query().vendorId;
    return [
      ...(!this.isScoped()
        ? [
            {
              kind: 'entity' as const,
              key: 'vendorId',
              label: this.i18n.instant('vendorAdmins.filters.vendor'),
              source: this.vendorSource,
            },
          ]
        : []),
      ...(vendorId
        ? [
            {
              kind: 'entity',
              key: 'roleId',
              label: this.i18n.instant('vendorAdmins.filters.role'),
              source: this.roleSource,
            } as const,
          ]
        : []),
      {
        key: 'isActive',
        label: this.i18n.instant('vendorAdmins.filters.active'),
        options: [
          { label: this.i18n.instant('vendorAdmins.status.active'), value: 1 },
          { label: this.i18n.instant('vendorAdmins.status.inactive'), value: 0 },
        ],
      },
      {
        key: 'isOwner',
        label: this.i18n.instant('vendorAdmins.filters.owner'),
        options: [
          { label: this.i18n.instant('vendorAdmins.status.owner'), value: 1 },
          { label: this.i18n.instant('vendorAdmins.status.staff'), value: 0 },
        ],
      },
    ];
  });
  readonly columns = translatedComputed(() =>
    vendorAdminColumns(this.i18n, this.activeLabels(), { includeVendor: !this.isScoped() }),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.createPermission)
      ? this.i18n.instant('vendorAdmins.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<VendorAdminListItem, VendorAdminFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: VENDOR_ADMIN_FILTER_SPEC,
        fetch: (query) => {
          const vendorId = this.scopedVendorId();
          return vendorId
            ? this.adminsApi.listByVendor(vendorId, query as VendorAdminListQuery)
            : this.adminsApi.list({
                ...query,
                roleId:
                  this.relatedScope?.['roleId'] ?? (query.vendorId ? query.roleId : undefined),
              } as VendorAdminListQuery);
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
    const vendorChanged = !this.isScoped() && query['vendorId'] !== this.query().vendorId;
    this.list.applyFilters(vendorChanged ? { ...query, roleId: undefined } : query);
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

  goToCreate(): void {
    const vendorId = this.scopedVendorId() ?? this.query().vendorId ?? null;
    void this.router.navigate(['/vendor-admins/new'], {
      queryParams: { vendorId, lockVendor: this.isScoped() ? 1 : null },
    });
  }

  confirmDeactivate(admin: VendorAdminListItem): void {
    this.actions.confirmDeactivate(admin, { onSuccess: () => this.list.reload() });
  }

  confirmActivate(admin: VendorAdminListItem): void {
    this.actions.confirmActivate(admin, { onSuccess: () => this.list.reload() });
  }

  confirmRestore(admin: VendorAdminListItem): void {
    this.actions.confirmRestore(admin, { onSuccess: () => this.list.reload() });
  }

  confirmDelete(admin: VendorAdminListItem): void {
    this.actions.confirmDelete(admin, { onSuccess: () => this.list.reload() });
  }

  private loadRoleOptions(
    query: EntitySelectQuery,
  ): Observable<Paginated<DropdownOption> | undefined> {
    const vendorId = this.scopedVendorId() ?? this.query().vendorId;
    if (!vendorId) return of(emptyPaginated<DropdownOption>(query));
    return this.rolesApi
      .listAll(vendorId, query)
      .pipe(
        map((page) =>
          page ? { ...page, items: vendorRoleOptions(page.items, this.i18n) } : undefined,
        ),
      );
  }
}
