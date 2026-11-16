import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, finalize, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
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
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { RolesApiService } from '../../services/roles-api.service';
import { RoleAdminsTabComponent } from './role-admins-tab/role-admins-tab.component';
import { numericRouteId } from '@shared/utils/route-params';
import { permissionTypeVariant } from '@shared/utils/permission-type-variant';
import { PageStatus } from '@shared/utils/page-status';

const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const SUPER_ADMIN_ROLE_ID = 1;

@Component({
  selector: 'app-role-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PermissionMatrixComponent,
    BidiTranslateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    HasPermissionDirective,
    EmptyStateComponent,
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
  private readonly destroyRef = inject(DestroyRef);

  readonly rolePermissionType = RolePermissionType;
  readonly rolesUpdatePermission = ROLES_UPDATE_PERMISSION;
  readonly rolesDestroyPermission = ROLES_DESTROY_PERMISSION;
  readonly superAdminRoleId = SUPER_ADMIN_ROLE_ID;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly role = signal<RoleDetail | null>(null);
  readonly roleId = signal<number | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);

  /** Total reported by the admins tab once it has fetched; null until then. */
  private readonly adminsLoadedTotal = signal<number | null>(null);

  /**
   * The role resource already carries `admins_count`; the tab badge prefers
   * the loaded page's total once the tab has actually been fetched.
   */
  readonly adminsTotal = computed(
    () => this.adminsLoadedTotal() ?? this.role()?.admins_count ?? null,
  );
  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => [
    {
      id: 'details',
      labelKey: 'relationships.overview',
      icon: 'ri-information-line',
    },
    {
      id: 'admins',
      labelKey: 'roles.detail.tabs.admins',
      icon: 'ri-team-line',
      permission: ADMINS_SHOW_PERMISSION,
      count: this.adminsTotal(),
    },
  ]);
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
    const unknown = [...keys].filter((key) => !known.has(key)).map((key) => ({ key, label: key }));
    if (unknown.length > 0) {
      grouped.push({
        label: this.i18n.instant('roles.form.permissions.unknownGroup'),
        permissions: unknown,
      });
    }

    return grouped;
  });
  /** `ALL` must not inherit the chip's `1 = success` heuristic — see the helper. */
  readonly permissionTypeVariant = permissionTypeVariant;

  readonly permissionTypeLabels = computed<Readonly<Record<RolePermissionType, string>>>(() => {
    this.i18n.catalogueVersion();
    return withEnumColors(RolePermissionType, {
      [RolePermissionType.ALL]: this.i18n.instant('roles.permissionType.all'),
      [RolePermissionType.CUSTOM]: this.i18n.instant('roles.permissionType.custom'),
    });
  });
  readonly permissionLabelMap = computed<Readonly<Record<string, string>>>(() => {
    const labels = toPermissionLabelMap(this.permissionGroups());
    return Object.fromEntries(labels);
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.roleId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  reload(): void {
    const id = this.roleId();
    if (id === null) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.role.set(null);
      return;
    }

    const isRefresh = this.role()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.role.set(null);
      this.status.set('loading');
    }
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
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (role) => {
          if (!role) {
            this.status.set('not-found');
            this.role.set(null);
            return;
          }
          this.role.set(role);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.role.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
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
            this.role.set(null);
            return;
          }
          this.toast.error(error.message);
        },
      });
  }

  backToList(): void {
    void this.router.navigate(['/roles']);
  }

  permissionTypeLabel(role: RoleDetail): string {
    return this.permissionTypeLabels()[role.permission_type];
  }
}

function toPermissionLabelMap(groups: readonly PermissionGroupView[]): ReadonlyMap<string, string> {
  const labels = new Map<string, string>();
  groups.forEach((group) => {
    group.permissions.forEach((permission) => labels.set(permission.key, permission.label));
  });
  return labels;
}
