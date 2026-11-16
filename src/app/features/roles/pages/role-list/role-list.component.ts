import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { ChangeDetectionStrategy, Component, Signal, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ROLE_PERMISSIONS } from '@features/roles/roles.permissions';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Role } from '@domain/models/role.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableColumn,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { permissionTypeVariant } from '@shared/utils/permission-type-variant';
import { RolesApiService } from '../../services/roles-api.service';

const SUPER_ADMIN_ROLE_ID = 1;

/**
 * Column keys sent to the table as sortable (server-side sort headers). The
 * keys are real resource columns; `sortBy`/`sortDirection` ride the URL query
 * and the list request, forward-compatible with the backend filter.
 */
const SORTABLE_COLUMNS: readonly string[] = ['name', 'admins_count'];

@Component({
  selector: 'app-role-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './role-list.component.html',
  styleUrl: './role-list.component.scss',
})
export class RoleListComponent {
  private readonly rolesApi = inject(RolesApiService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  /** URL-driven list pipeline shared with every other feature list page. */
  private readonly list = new ListPageController<Role>({
    fetch: (query) =>
      this.rolesApi.list({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        sort: query.sort,
      }),
  });

  readonly rolesShowPermission = ROLE_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: Role): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.rolesShowPermission)
      ? ['/roles', row.id]
      : null;
  readonly rolesCreatePermission = ROLE_PERMISSIONS.create;
  readonly rolesUpdatePermission = ROLE_PERMISSIONS.update;
  readonly rolesDestroyPermission = ROLE_PERMISSIONS.destroy;
  readonly superAdminRoleId = SUPER_ADMIN_ROLE_ID;
  readonly sortableColumns = SORTABLE_COLUMNS;

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;

  readonly filterQuery: Signal<FilterBarQuery> = this.list.filterQuery;
  readonly isFiltered = this.list.isFiltered;
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.rolesCreatePermission)
      ? this.i18n.instant('roles.actions.create')
      : null,
  );
  /** `ALL` must not inherit the chip's `1 = success` heuristic — see the helper. */
  readonly permissionTypeVariant = permissionTypeVariant;

  readonly permissionTypeLabels = translatedComputed<Readonly<Record<RolePermissionType, string>>>(
    () =>
      withEnumColors(RolePermissionType, {
        [RolePermissionType.ALL]: this.i18n.instant('roles.permissionType.all'),
        [RolePermissionType.CUSTOM]: this.i18n.instant('roles.permissionType.custom'),
      }),
  );
  readonly columns = translatedComputed<readonly DataTableColumn<Role>[]>(() => {
    return [
      // Every list leads with the record id — see admin-list for the rationale.
      { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
      {
        reference: (row: Role) => ({ type: 'role' as const, id: row.id }),
        key: 'name',
        header: this.i18n.instant('roles.list.columns.name'),
      },
      {
        key: 'description',
        header: this.i18n.instant('roles.list.columns.description'),
        cell: (role) => role.description ?? this.i18n.instant('roles.list.noDescription'),
      },
      {
        key: 'permissionType',
        header: this.i18n.instant('roles.list.columns.permissionType'),
        cell: (role) => this.permissionTypeLabel(role.permission_type),
      },
      {
        key: 'admins_count',
        header: this.i18n.instant('roles.list.columns.adminsCount'),
        cell: (role) => role.admins_count ?? 0,
        align: 'end',
      },
      {
        key: 'actions',
        header: this.i18n.instant('roles.list.actions'),
      },
    ];
  });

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

  goToCreate(): void {
    void this.router.navigate(['/roles/new']);
  }

  retry(): void {
    this.list.retry();
  }

  confirmDelete(role: Role): void {
    this.confirm.run(
      {
        title: 'roles.delete.title',
        body: 'roles.delete.body',
        confirmLabel: 'roles.actions.delete',
        destructive: true,
      },
      () => this.rolesApi.destroy(role.id),
      { success: 'roles.delete.success', onSuccess: () => this.list.reload() },
    );
  }

  private permissionTypeLabel(value: RolePermissionType): string {
    if (value === RolePermissionType.ALL) {
      return this.i18n.instant('roles.permissionType.all');
    }
    return this.i18n.instant('roles.permissionType.custom');
  }
}
