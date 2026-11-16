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
import { of } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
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
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { permissionTypeVariant } from '@shared/utils/permission-type-variant';
import {
  TenantRoleFilters,
  TenantRoleListQuery,
  TENANT_ROLE_FILTER_SPEC,
} from '../../models/tenant-role-filters.model';
import { TenantRolesApiService } from '../../services/tenant-roles-api.service';
import { TENANT_ROLE_PERMISSIONS } from '../../tenant-roles.permissions';
import { TENANT_ROLE_SORTABLE_COLUMNS, tenantRoleColumns } from './tenant-role-list-view';

@Component({
  selector: 'app-tenant-role-list',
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
  templateUrl: './tenant-role-list.component.html',
  styleUrl: './tenant-role-list.component.scss',
})
export class TenantRoleListComponent implements OnInit {
  private readonly rolesApi = inject(TenantRolesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly tenantLookup = inject(TenantLookup);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  private list!: ListPageController<TenantRoleListItem, TenantRoleFilters>;
  readonly scopedTenantId = input<number | null>(null);
  readonly scopedTenantName = input<string | null>(null);
  readonly isScoped = computed(() => this.scopedTenantId() !== null);
  readonly scopeQueryParams = computed(() => {
    const tenantId = this.scopedTenantId();
    return tenantId ? { tenantId } : null;
  });

  readonly showPermission = TENANT_ROLE_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: TenantRoleListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.showPermission)
      ? ['/tenant-roles', row.id]
      : null;
  readonly createPermission = TENANT_ROLE_PERMISSIONS.create;
  readonly updatePermission = TENANT_ROLE_PERMISSIONS.update;
  readonly destroyPermission = TENANT_ROLE_PERMISSIONS.destroy;
  readonly sortableColumns = TENANT_ROLE_SORTABLE_COLUMNS;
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
  /** The required tenant scope is not a narrowing filter for empty-state copy. */
  readonly isFiltered = computed(() => Boolean(this.query().search));
  readonly hasTenant = computed(() => Boolean(this.scopedTenantId() ?? this.query().tenantId));
  readonly selectedTenantName = computed(() => {
    const tenantId = this.scopedTenantId() ?? this.query().tenantId;
    return this.scopedTenantName() ?? (tenantId ? this.tenantLookup.nameFor(tenantId) : undefined);
  });
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() =>
    this.isScoped()
      ? []
      : [
          {
            kind: 'entity',
            key: 'tenantId',
            label: this.i18n.instant('tenantRoles.filters.tenant'),
            source: (query) => this.tenantsApi.listDropdown(query.search),
          },
        ],
  );
  readonly sortDefinition = translatedComputed<FilterBarSortDefinition>(() => ({
    fieldLabel: this.i18n.instant('tenantRoles.list.sort.field'),
    directionLabel: this.i18n.instant('tenantRoles.list.sort.direction'),
    noneLabel: this.i18n.instant('tenantRoles.list.sort.none'),
    ascendingLabel: this.i18n.instant('tenantRoles.list.sort.asc'),
    descendingLabel: this.i18n.instant('tenantRoles.list.sort.desc'),
    options: [
      { value: 'id', label: this.i18n.instant('tenantRoles.list.sort.id') },
      { value: 'created_at', label: this.i18n.instant('tenantRoles.list.sort.createdAt') },
      { value: 'updated_at', label: this.i18n.instant('tenantRoles.list.sort.updatedAt') },
    ],
  }));
  readonly columns = translatedComputed(() => tenantRoleColumns(this.i18n));
  /** `ALL` must not inherit the chip's `1 = success` heuristic — see the helper. */
  readonly permissionTypeVariant = permissionTypeVariant;

  readonly permissionTypeLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    withEnumColors(TenantRolePermissionType, {
      [TenantRolePermissionType.ALL]: this.i18n.instant('tenantRoles.form.permissionType.all'),
      [TenantRolePermissionType.CUSTOM]: this.i18n.instant(
        'tenantRoles.form.permissionType.custom',
      ),
    }),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.createPermission)
      ? this.i18n.instant('tenantRoles.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<TenantRoleListItem, TenantRoleFilters>(
      {
        filters: TENANT_ROLE_FILTER_SPEC,
        fetch: (query) => {
          const tenantId = this.scopedTenantId() ?? query.tenantId;
          return tenantId
            ? this.rolesApi.list({ ...query, tenantId } as TenantRoleListQuery)
            : of(emptyPaginated<TenantRoleListItem>(query));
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
    void this.router.navigate(['/tenant-roles/new'], {
      queryParams: { tenantId, lockTenant: this.isScoped() ? 1 : null },
    });
  }

  confirmDelete(role: TenantRoleListItem): void {
    const hasCount = role.admins_count !== undefined;
    this.confirm.run(
      {
        title: 'tenantRoles.delete.title',
        body: hasCount ? 'tenantRoles.delete.prompt' : 'tenantRoles.delete.promptWithoutCount',
        bodyParams: hasCount ? { name: role.name, count: role.admins_count } : { name: role.name },
        confirmLabel: 'tenantRoles.actions.delete',
        destructive: true,
      },
      () => this.rolesApi.destroy(role.id),
      { success: 'tenantRoles.delete.success', onSuccess: () => this.list.reload() },
    );
  }
}
