import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { VendorRole } from '@domain/models/vendor-role.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { VendorNamePipe } from '@shared/pipes/vendor-name.pipe';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { permissionTypeVariant } from '@shared/utils/permission-type-variant';
import { VendorPermissionsApiService } from '../../services/vendor-permissions-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VENDOR_ROLE_PERMISSIONS } from '../../vendor-roles.permissions';

@Component({
  selector: 'app-vendor-role-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    EntityLinkComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    InfoCardComponent,
    PermissionMatrixComponent,
    StatusChipComponent,
    VendorNamePipe,
  ],
  templateUrl: './vendor-role-detail.component.html',
  styleUrl: './vendor-role-detail.component.scss',
})
export class VendorRoleDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('vendor-role', this.role()?.id));
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly permissionsApi = inject(VendorPermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly updatePermission = VENDOR_ROLE_PERMISSIONS.update;
  readonly destroyPermission = VENDOR_ROLE_PERMISSIONS.destroy;
  readonly rolePermissionType = VendorRolePermissionType;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly role = signal<VendorRole | null>(null);
  readonly roleId = signal<number | null>(null);
  readonly contextVendorId = signal<number | null>(null);
  readonly scopeQueryParams = computed(() => {
    const vendorId = this.contextVendorId();
    return vendorId ? { vendorId } : null;
  });
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  /** `ALL` must not inherit the chip's `1 = success` heuristic — see the helper. */
  readonly permissionTypeVariant = permissionTypeVariant;

  readonly permissionTypeLabels = computed<Readonly<Record<number, string>>>(() => {
    this.i18n.catalogueVersion();
    return withEnumColors(VendorRolePermissionType, {
      [VendorRolePermissionType.ALL]: this.i18n.instant('vendorRoles.form.permissionType.all'),
      [VendorRolePermissionType.CUSTOM]: this.i18n.instant(
        'vendorRoles.form.permissionType.custom',
      ),
    });
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.roleId.set(numericRouteId(params.get('id')));
      this.contextVendorId.set(
        positiveIntegerQueryValue(this.route.snapshot?.queryParamMap?.get('vendorId')) ?? null,
      );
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
          this.toast.error('vendorRoles.detail.permissions.catalogueFailed');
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
          this.contextVendorId.set(role.vendor_id);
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

  confirmDelete(role: VendorRole): void {
    this.confirm.run(
      {
        title: 'vendorRoles.delete.title',
        body: 'vendorRoles.delete.prompt',
        bodyParams: { name: role.name, count: role.admins_count },
        confirmLabel: 'vendorRoles.actions.delete',
        destructive: true,
      },
      () => this.rolesApi.destroy(role.id),
      {
        success: 'vendorRoles.delete.success',
        onSuccess: () => this.navigateToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.role.set(null);
            return true;
          }
          return false;
        },
      },
    );
  }

  backToList(): void {
    this.navigateToList();
  }

  private navigateToList(): void {
    const queryParams = this.scopeQueryParams();
    void (queryParams
      ? this.router.navigate(['/vendor-roles'], { queryParams })
      : this.router.navigate(['/vendor-roles']));
  }
}
