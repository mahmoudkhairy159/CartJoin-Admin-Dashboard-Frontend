import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { RoleDetail } from '@domain/models/role.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { personInitials } from '@shared/utils/person-initials';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { RolesApiService } from '../../services/roles-api.service';
import { RoleAdminsTabComponent } from './role-admins-tab/role-admins-tab.component';

const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const SUPER_ADMIN_ROLE_ID = 1;

/** Tab identities, mirrored into `?tab=` so a tab is linkable and survives reload. */
const TABS = ['details', 'admins'] as const;
type RoleDetailTab = (typeof TABS)[number];

type DetailStatus = 'loading' | 'ready' | 'error' | 'not-found';

@Component({
  selector: 'app-role-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatCardModule,
    MatTabsModule,
    ActionButtonComponent,
    HasPermissionDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
    RoleAdminsTabComponent,
  ],
  templateUrl: './role-detail.component.html',
  styleUrl: './role-detail.component.scss',
})
export class RoleDetailComponent {
  private readonly rolesApi = inject(RolesApiService);
  private readonly permissionsApi = inject(PermissionsApiService);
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
  readonly roleId = signal<number | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  readonly activeTab = signal<RoleDetailTab>('details');

  /** Total reported by the admins tab once it has fetched; null until then. */
  private readonly adminsLoadedTotal = signal<number | null>(null);

  readonly canViewAdmins = computed(() =>
    this.permissions.has(this.session.admin()?.role, ADMINS_SHOW_PERMISSION),
  );
  /**
   * The role resource already carries `admins_count`; the tab badge prefers
   * the loaded page's total once the tab has actually been fetched.
   */
  readonly adminsTotal = computed(
    () => this.adminsLoadedTotal() ?? this.role()?.admins_count ?? null,
  );
  readonly selectedTabIndex = computed(() =>
    this.canViewAdmins() ? TABS.indexOf(this.activeTab()) : 0,
  );
  /** Custom grants only — an ALL role is labelled, not counted. */
  readonly grantedCount = computed(() => this.role()?.permissions?.length ?? 0);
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

    const known = new Set(
      grouped.flatMap((group) => group.permissions.map((item) => String(item.key))),
    );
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

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.roleId.set(numericId(params.get('id')));
      this.reload();
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.activeTab.set(readTab(params.get('tab')));
    });
  }

  reload(): void {
    const id = this.roleId();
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

  onAdminsTotal(total: number | null): void {
    this.adminsLoadedTotal.set(total);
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
}

function readTab(value: string | null): RoleDetailTab {
  return TABS.includes(value as RoleDetailTab) ? (value as RoleDetailTab) : 'details';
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
