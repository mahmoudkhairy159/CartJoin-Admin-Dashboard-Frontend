import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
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
import { map, of } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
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
import { emptyPaginated } from '@shared/utils/list-query';
import { ListPageController } from '@shared/utils/list-page';
import { permissionTypeVariant } from '@shared/utils/permission-type-variant';
import {
  VendorRoleFilters,
  VendorRoleListQuery,
  VENDOR_ROLE_FILTER_SPEC,
} from '../../models/vendor-role-filters.model';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VENDOR_ROLE_PERMISSIONS } from '../../vendor-roles.permissions';
import { VENDOR_ROLE_SORTABLE_COLUMNS, vendorRoleColumns } from './vendor-role-list-view';

@Component({
  selector: 'app-vendor-role-list',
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
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './vendor-role-list.component.html',
  styleUrl: './vendor-role-list.component.scss',
})
export class VendorRoleListComponent implements OnInit {
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<VendorRoleListItem, VendorRoleFilters>;
  readonly scopedVendorId = input<number | null>(null);
  readonly scopedVendorName = input<string | null>(null);
  readonly isScoped = computed(() => this.scopedVendorId() !== null);
  readonly scopeQueryParams = computed(() => {
    const vendorId = this.scopedVendorId();
    return vendorId ? { vendorId } : null;
  });

  readonly showPermission = VENDOR_ROLE_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: VendorRoleListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.showPermission)
      ? ['/vendor-roles', row.id]
      : null;
  readonly createPermission = VENDOR_ROLE_PERMISSIONS.create;
  readonly updatePermission = VENDOR_ROLE_PERMISSIONS.update;
  readonly destroyPermission = VENDOR_ROLE_PERMISSIONS.destroy;
  readonly sortableColumns = VENDOR_ROLE_SORTABLE_COLUMNS;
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
  readonly isFiltered = computed(() => Boolean(this.query().search));
  readonly hasVendor = computed(() => Boolean(this.scopedVendorId() ?? this.query().vendorId));
  readonly selectedVendorName = computed(() => {
    const vendorId = this.scopedVendorId() ?? this.query().vendorId;
    return this.scopedVendorName() ?? (vendorId ? `#${vendorId}` : undefined);
  });
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() =>
    this.isScoped()
      ? []
      : [
          {
            kind: 'entity',
            key: 'vendorId',
            label: this.i18n.instant('vendorRoles.filters.vendor'),
            source: (query) => this.vendorsApi.listDropdown(query.search),
          },
        ],
  );
  readonly sortDefinition = translatedComputed<FilterBarSortDefinition>(() => ({
    fieldLabel: this.i18n.instant('vendorRoles.list.sort.field'),
    directionLabel: this.i18n.instant('vendorRoles.list.sort.direction'),
    noneLabel: this.i18n.instant('vendorRoles.list.sort.none'),
    ascendingLabel: this.i18n.instant('vendorRoles.list.sort.asc'),
    descendingLabel: this.i18n.instant('vendorRoles.list.sort.desc'),
    options: [
      { value: 'id', label: this.i18n.instant('vendorRoles.list.sort.id') },
      { value: 'created_at', label: this.i18n.instant('vendorRoles.list.sort.createdAt') },
      { value: 'updated_at', label: this.i18n.instant('vendorRoles.list.sort.updatedAt') },
    ],
  }));
  readonly columns = translatedComputed(() => vendorRoleColumns(this.i18n));
  /** `ALL` must not inherit the chip's `1 = success` heuristic — see the helper. */
  readonly permissionTypeVariant = permissionTypeVariant;

  readonly permissionTypeLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    withEnumColors(VendorRolePermissionType, {
      [VendorRolePermissionType.ALL]: this.i18n.instant('vendorRoles.form.permissionType.all'),
      [VendorRolePermissionType.CUSTOM]: this.i18n.instant(
        'vendorRoles.form.permissionType.custom',
      ),
    }),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.createPermission)
      ? this.i18n.instant('vendorRoles.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<VendorRoleListItem, VendorRoleFilters>(
      {
        filters: VENDOR_ROLE_FILTER_SPEC,
        fetch: (query) => {
          const vendorId = this.scopedVendorId() ?? query.vendorId;
          return vendorId
            ? this.rolesApi
                .listAll(vendorId, query.search)
                .pipe(
                  map((roles) => toLocalVendorRolePage(roles ?? [], query as VendorRoleListQuery)),
                )
            : of(emptyPaginated<VendorRoleListItem>(query));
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
    const vendorId = this.scopedVendorId() ?? this.query().vendorId ?? null;
    void this.router.navigate(['/vendor-roles/new'], {
      queryParams: { vendorId, lockVendor: this.isScoped() ? 1 : null },
    });
  }

  confirmDelete(role: VendorRoleListItem): void {
    const hasCount = role.admins_count !== undefined;
    this.confirm.run(
      {
        title: 'vendorRoles.delete.title',
        body: hasCount ? 'vendorRoles.delete.prompt' : 'vendorRoles.delete.promptWithoutCount',
        bodyParams: hasCount ? { name: role.name, count: role.admins_count } : { name: role.name },
        confirmLabel: 'vendorRoles.actions.delete',
        destructive: true,
      },
      () => this.rolesApi.destroy(role.id),
      { success: 'vendorRoles.delete.success', onSuccess: () => this.list.reload() },
    );
  }
}

function toLocalVendorRolePage(
  roles: readonly VendorRoleListItem[],
  query: VendorRoleListQuery,
): Paginated<VendorRoleListItem> {
  const page = query.page ?? 1;
  const perPage = query.per_page ?? 10;
  const matched = filterRolesBySearch(roles, query.search);
  const sorted = sortRoles(matched, query.sort);
  const start = (page - 1) * perPage;
  const items = sorted.slice(start, start + perPage);

  return {
    items,
    pagination: {
      total: sorted.length,
      per_page: perPage,
      current_page: page,
      last_page: Math.max(1, Math.ceil(sorted.length / perPage)),
      from: items.length > 0 ? start + 1 : null,
      to: items.length > 0 ? start + items.length : null,
    },
  };
}

function filterRolesBySearch(
  roles: readonly VendorRoleListItem[],
  search: string | undefined,
): VendorRoleListItem[] {
  const needle = search?.trim().toLocaleLowerCase();
  if (!needle) {
    return [...roles];
  }

  return roles.filter((role) => {
    const name = role.name?.toLocaleLowerCase() ?? '';
    const description = role.description?.toLocaleLowerCase() ?? '';
    return name.includes(needle) || description.includes(needle);
  });
}

function sortRoles(
  roles: readonly VendorRoleListItem[],
  sort: VendorRoleListQuery['sort'],
): VendorRoleListItem[] {
  if (!sort) {
    return [...roles];
  }

  return [...roles].sort((left, right) => {
    const result = compareValue(left[sort.field], right[sort.field]);
    return sort.direction === 'asc' ? result : -result;
  });
}

function compareValue(
  left: number | string | undefined,
  right: number | string | undefined,
): number {
  if (left === right) {
    return 0;
  }
  if (left === undefined) {
    return 1;
  }
  if (right === undefined) {
    return -1;
  }
  return left < right ? -1 : 1;
}
