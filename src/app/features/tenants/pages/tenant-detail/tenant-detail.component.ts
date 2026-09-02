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
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Tenant } from '@domain/models/tenant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { TenantOwnersSummaryComponent } from '../../components/tenant-owners-summary/tenant-owners-summary.component';
import { WorkingHoursSummaryComponent } from '../../components/working-hours-summary/working-hours-summary.component';
import { personInitials } from '@shared/utils/person-initials';
import { TAX_FILTER_SPEC } from '@features/taxes/models/tax-filters.model';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import { TENANT_ADMIN_FILTER_SPEC } from '@features/tenant-admins/models/tenant-admin-filters.model';
import { TENANT_BRANCH_FILTER_SPEC } from '@features/tenant-branches/models/tenant-branch-filters.model';
import { TENANT_ROLE_FILTER_SPEC } from '@features/tenant-roles/models/tenant-role-filters.model';
import { TENANT_VENDOR_FILTER_SPEC } from '@features/tenant-vendors/models/tenant-vendor-filters.model';
import { TENANT_VENDOR_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { TENANT_BRANCH_PERMISSIONS } from '../../../tenant-branches/tenant-branches.permissions';
import { TENANT_PERMISSIONS } from '../../tenants.permissions';
import { createTenantActions } from '../../tenant-actions';
import { tenantTypeLabels } from '../tenant-list/tenant-list-view';
import { TenantsApiService } from '../../services/tenants-api.service';
import { TenantBranchesTabComponent } from './tabs/tenant-branches-tab/tenant-branches-tab.component';
import { TenantAdminsTabComponent } from './tabs/tenant-admins-tab/tenant-admins-tab.component';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_SETTINGS_PERMISSIONS } from '@features/tenant-settings/tenant-settings.permissions';
import { TenantRolesTabComponent } from './tabs/tenant-roles-tab/tenant-roles-tab.component';
import { TENANT_ROLE_PERMISSIONS } from '@features/tenant-roles/tenant-roles.permissions';
import { TenantTaxesTabComponent } from './tabs/tenant-taxes-tab/tenant-taxes-tab.component';
import { TenantVendorsTabComponent } from './tabs/tenant-vendors-tab/tenant-vendors-tab.component';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';

@Component({
  selector: 'app-tenant-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    RouterLink,
    MatCardModule,
    MatSlideToggleModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    HasPermissionDirective,
    InfoCardComponent,
    LocalDateTimePipe,
    StatusChipComponent,
    TenantOwnersSummaryComponent,
    WorkingHoursSummaryComponent,
    TenantBranchesTabComponent,
    TenantAdminsTabComponent,
    TenantRolesTabComponent,
    TenantTaxesTabComponent,
    TenantVendorsTabComponent,
  ],
  templateUrl: './tenant-detail.component.html',
})
export class TenantDetailComponent {
  readonly relatedTabs = computed(() => relatedDetailTabs('tenant', this.tenant()?.id));
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actions = createTenantActions(this.tenantsApi, this.i18n);
  private readonly reloadRequest = new Subject<void>();

  readonly tenantsShowPermission = TENANT_PERMISSIONS.show;
  readonly tenantsUpdatePermission = TENANT_PERMISSIONS.update;
  readonly tenantsDestroyPermission = TENANT_PERMISSIONS.destroy;
  readonly tenantSettingsShowPermission = TENANT_SETTINGS_PERMISSIONS.show;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly tenant = signal<Tenant | null>(null);
  readonly togglingId = this.actions.togglingId;
  readonly activeLabels = this.actions.activeLabels;
  readonly typeLabels = translatedComputed(() => tenantTypeLabels(this.i18n));
  readonly initials = computed(() => personInitials(this.tenant()?.name ?? ''));
  readonly canToggleActive = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.tenantsUpdatePermission),
  );

  /**
   * Tab catalogue. Feature 005 inserts an Admins entry here — keep the list
   * data-driven so that addition is a single row, not a template rewrite.
   */
  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'tenants.tabs.overview', icon: 'ri-store-2-line' },
    {
      id: 'branches',
      labelKey: 'tenants.tabs.branches',
      icon: 'ri-map-pin-line',
      permission: TENANT_BRANCH_PERMISSIONS.show,
    },
    {
      id: 'admins',
      labelKey: 'tenantAdmins.tab.title',
      icon: 'ri-user-star-line',
      permission: TENANT_ADMIN_PERMISSIONS.show,
    },
    {
      id: 'roles',
      labelKey: 'tenants.tabs.roles',
      icon: 'ri-user-settings-line',
      permission: TENANT_ROLE_PERMISSIONS.show,
    },
    {
      id: 'taxes',
      labelKey: 'tenants.tabs.taxes',
      icon: 'ri-percent-line',
      permission: TAX_PERMISSIONS.show,
    },
    {
      id: 'tenant-vendors',
      labelKey: 'tenantVendors.tab.title',
      icon: 'ri-store-3-line',
      permission: TENANT_VENDOR_PERMISSIONS.show,
    },
  ];
  readonly embeddedListFilterSpecs = [
    TENANT_BRANCH_FILTER_SPEC,
    TENANT_ADMIN_FILTER_SPEC,
    TENANT_ROLE_FILTER_SPEC,
    TAX_FILTER_SPEC,
    TENANT_VENDOR_FILTER_SPEC,
  ];

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.tenant.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.loadTenant(id)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  confirmDelete(tenant: Tenant): void {
    this.actions.confirmDelete(tenant, {
      onSuccess: () => void this.router.navigate(['/tenants']),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmToggleActive(tenant: Tenant, event: MouseEvent): void {
    this.actions.confirmToggleActive(tenant, event, {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  backToList(): void {
    void this.router.navigate(['/tenants']);
  }

  activeStateLabel(tenant: Tenant): string {
    return this.activeLabels()[tenant.is_active];
  }

  typeLabel(tenant: Tenant): string {
    return this.typeLabels()[tenant.type];
  }

  private loadTenant(id: number) {
    const isRefresh = this.tenant()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.tenant.set(null);
      this.status.set('loading');
    }

    return this.tenantsApi.show(id).pipe(
      tap((tenant) => {
        if (!tenant) {
          this.status.set('not-found');
          this.tenant.set(null);
          return;
        }
        this.tenant.set(tenant);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.tenant.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
      finalize(() => this.refreshing.set(false)),
    );
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.tenant.set(null);
      return true;
    }
    return false;
  }
}
