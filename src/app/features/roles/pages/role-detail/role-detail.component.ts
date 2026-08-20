import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { AdministratorListItem } from '@domain/models/admin.model';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { RoleDetail } from '@domain/models/role.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { emptyPaginated } from '@shared/utils/list-query';
import { personInitials } from '@shared/utils/person-initials';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { RolesApiService } from '../../services/roles-api.service';

const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const SUPER_ADMIN_ROLE_ID = 1;

/** Tab identities, mirrored into `?tab=` so a tab is linkable and survives reload. */
const TABS = ['details', 'admins'] as const;
type RoleDetailTab = (typeof TABS)[number];

type DetailStatus = 'loading' | 'ready' | 'error' | 'not-found';
type AdminsStatus = 'idle' | 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-role-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatCardModule,
    MatTabsModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
templateUrl: './role-detail.component.html',
styleUrl: './role-detail.component.scss',
})
export class RoleDetailComponent {
  private readonly rolesApi = inject(RolesApiService);
  private readonly permissionsApi = inject(PermissionsApiService);
  private readonly adminsApi = inject(AdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly rolePermissionType = RolePermissionType;
  readonly rolesUpdatePermission = ROLES_UPDATE_PERMISSION;
  readonly rolesDestroyPermission = ROLES_DESTROY_PERMISSION;
  readonly superAdminRoleId = SUPER_ADMIN_ROLE_ID;
  readonly status = signal<DetailStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly role = signal<RoleDetail | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  readonly activeTab = signal<RoleDetailTab>('details');

  readonly adminsStatus = signal<AdminsStatus>('idle');
  readonly adminsErrorMessage = signal('errors.generic');
  readonly adminsPage = signal<Paginated<AdministratorListItem> | null>(null);
  private readonly adminsQuery = signal<{ page: number; per_page: number }>({
    page: 1,
    per_page: 10,
  });

  readonly canViewAdmins = computed(() =>
    this.permissions.has(this.session.admin()?.role, ADMINS_SHOW_PERMISSION),
  );
  /**
   * The role resource already carries `admins_count`; the tab badge falls back
   * to the loaded page's total once the tab has actually been fetched.
   */
  readonly adminsTotal = computed(
    () => this.adminsPage()?.pagination.total ?? this.role()?.admins_count ?? null,
  );
  readonly selectedTabIndex = computed(() =>
    this.canViewAdmins() ? TABS.indexOf(this.activeTab()) : 0,
  );
  /** Custom grants only — an ALL role is labelled, not counted. */
  readonly grantedCount = computed(() => this.role()?.permissions?.length ?? 0);
  readonly customPermissionLabels = computed(() => {
    const currentRole = this.role();
    if (!currentRole?.permissions) {
      return [];
    }
    const labels = toPermissionLabelMap(this.permissionGroups());
    return currentRole.permissions.map((key) => ({ key, label: labels.get(key) ?? key }));
  });
  readonly groupedCustomPermissions = computed(() => {
    const currentRole = this.role();
    const keys = new Set<string>(currentRole?.permissions ?? []);
    if (keys.size === 0) {
      return [];
    }

    const groups = this.permissionGroups();
    const grouped = groups
      .map((group) => ({
        label: group.label,
        permissions: group.permissions
          .filter((permission) => keys.has(String(permission.key)))
          .map((permission) => ({ key: permission.key, label: permission.label })),
      }))
      .filter((group) => group.permissions.length > 0);

    const known = new Set(grouped.flatMap((group) => group.permissions.map((item) => String(item.key))));
    const unknown = [...keys]
      .filter((key) => !known.has(key))
      .map((key) => ({ key, label: key }));
    if (unknown.length > 0) {
      grouped.push({
        label: this.i18n.instant('roles.form.permissions.unknownGroup'),
        permissions: unknown,
      });
    }

    return grouped;
  });
  readonly permissionTypeLabels = computed<Readonly<Record<RolePermissionType, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      [RolePermissionType.ALL]: this.i18n.instant('roles.permissionType.all'),
      [RolePermissionType.CUSTOM]: this.i18n.instant('roles.permissionType.custom'),
    };
  });
  readonly permissionLabelMap = computed<Readonly<Record<string, string>>>(() => {
    const labels = toPermissionLabelMap(this.permissionGroups());
    return Object.fromEntries(labels);
  });
  readonly activeLabels = computed<Readonly<Record<0 | 1, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      0: this.i18n.instant('admins.status.inactive'),
      1: this.i18n.instant('admins.status.active'),
    };
  });
  readonly adminColumns = computed<readonly DataTableColumn<AdministratorListItem>[]>(() => {
    this.i18n.catalogueVersion();
    return [
      // Every list leads with the record id — see admin-list for the rationale.
      { key: 'id', header: this.i18n.instant('table.columns.id') },
      {
        key: 'identity',
        header: this.i18n.instant('admins.list.columns.identity'),
        cell: (admin) => `${admin.name} (${admin.username})`,
      },
      { key: 'email', header: this.i18n.instant('admins.list.columns.email') },
      { key: 'phone', header: this.i18n.instant('admins.list.columns.phone') },
      {
        key: 'is_active',
        header: this.i18n.instant('admins.list.columns.active'),
        cell: (admin) => this.activeLabels()[admin.is_active],
      },
      { key: 'actions', header: this.i18n.instant('admins.list.actions') },
    ];
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.adminsPage.set(null);
      this.adminsStatus.set('idle');
      this.reload();

      // Moving between two roles keeps the query string, so queryParamMap does
      // not re-emit — refetch here or the admins tab would keep the old role's
      // (just-cleared) page.
      if (this.activeTab() === 'admins' && this.canViewAdmins()) {
        this.loadAdmins();
      }
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.activeTab.set(readTab(params.get('tab')));
      this.adminsQuery.set({
        page: positiveInteger(params.get('page')) ?? 1,
        per_page: positiveInteger(params.get('per_page')) ?? 10,
      });

      if (this.activeTab() === 'admins' && this.canViewAdmins()) {
        this.loadAdmins();
      }
    });
  }

  reload(): void {
    const id = numericId(this.route.snapshot.paramMap.get('id'));
    if (id === null) {
      this.status.set('not-found');
      return;
    }

    this.status.set('loading');
    this.permissionsApi
      .catalogue()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => this.permissionGroups.set(groups),
        error: () => {
          this.permissionGroups.set([]);
          this.toast.error('roles.detail.permissions.catalogueFailed');
        },
      });

    this.rolesApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (role) => {
          if (!role) {
            this.status.set('not-found');
            return;
          }
          this.role.set(role);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  /** Reflects the tab into `?tab=`, resetting the admin pager on every switch. */
  selectTab(index: number): void {
    const tab = TABS[index] ?? 'details';
    if (tab === this.activeTab()) {
      return;
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        tab: tab === 'details' ? null : tab,
        page: null,
        per_page: null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  applyAdminsPage(event: { page: number; per_page: number }): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: event.page, per_page: event.per_page },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  reloadAdmins(): void {
    this.loadAdmins();
  }

  /** Hands off to the admins list with the same role filter already applied. */
  goToFilteredAdmins(): void {
    const id = this.role()?.id;
    void this.router.navigate(['/admins'], {
      queryParams: id === undefined ? {} : { roleId: id },
    });
  }

  confirmDelete(role: RoleDetail): void {
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'roles.delete.title',
          body: 'roles.delete.body',
          confirmLabel: 'roles.actions.delete',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => this.rolesApi.destroy(role.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('roles.delete.success');
          void this.router.navigate(['/roles']);
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.toast.error(error.message);
        },
      });
  }

  backToList(): void {
    void this.router.navigate(['/roles']);
  }

  initials(name: string): string {
    return personInitials(name);
  }

  permissionTypeLabel(role: RoleDetail): string {
    return this.permissionTypeLabels()[role.permission_type];
  }

  /**
   * `GET /admins?roleId=` — the admins index filter (`AdminsFilter::roleId`),
   * server-side paginated like every other list in the app.
   */
  private loadAdmins(): void {
    const roleId = numericId(this.route.snapshot.paramMap.get('id'));
    if (roleId === null) {
      return;
    }

    const { page, per_page } = this.adminsQuery();
    this.adminsStatus.set('loading');
    this.adminsApi
      .list({ roleId, page, per_page })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.adminsPage.set(result ?? emptyPaginated<AdministratorListItem>({ page, per_page }));
          this.adminsStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.adminsErrorMessage.set(error.message || 'errors.generic');
          this.adminsStatus.set('error');
        },
      });
  }
}

function readTab(value: string | null): RoleDetailTab {
  return TABS.includes(value as RoleDetailTab) ? (value as RoleDetailTab) : 'details';
}

function positiveInteger(value: string | null): number | undefined {
  if (value === null) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function toPermissionLabelMap(groups: readonly PermissionGroupView[]): ReadonlyMap<string, string> {
  const labels = new Map<string, string>();
  groups.forEach((group) => {
    group.permissions.forEach((permission) => labels.set(permission.key, permission.label));
  });
  return labels;
}
