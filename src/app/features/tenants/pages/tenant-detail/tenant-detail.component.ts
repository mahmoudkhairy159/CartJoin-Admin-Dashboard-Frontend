import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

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
import { MatDialog } from '@angular/material/dialog';
import { TenantSupportDialogComponent } from '../../tenant-support-dialog.component';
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
import { createDetailPage } from '@shared/utils/detail-page';

@Component({
  selector: 'app-tenant-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    SummaryStripComponent,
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
  readonly tabGroups = [
    { id: 'overview', labelKey: 'relationships.groups.overview', tabIds: ['overview'] },
    {
      id: 'people',
      labelKey: 'relationships.groups.people',
      tabIds: ['branches', 'admins', 'roles', 'users', 'user-groups'],
    },
    {
      id: 'catalog',
      labelKey: 'relationships.groups.catalog',
      tabIds: ['products', 'categories', 'brands', 'price-lists', 'taxes', 'inventory-balances'],
    },
    {
      id: 'marketing',
      labelKey: 'relationships.groups.marketing',
      tabIds: ['banners', 'coupons', 'flash-sales'],
    },
    {
      id: 'vendors',
      labelKey: 'relationships.groups.vendors',
      tabIds: ['tenant-vendors', 'vendor-addresses', 'payout-accounts'],
    },
    {
      id: 'orders',
      labelKey: 'relationships.groups.orders',
      tabIds: ['orders', 'invoices', 'payments', 'refunds', 'returns', 'shipments', 'reviews'],
    },
    {
      id: 'finance',
      labelKey: 'relationships.groups.finance',
      tabIds: ['settlements', 'payouts', 'commissions', 'commission-adjustments'],
    },
    {
      id: 'content',
      labelKey: 'relationships.groups.content',
      tabIds: [
        'faq-categories',
        'faqs',
        'cms-pages',
        'content-blocks',
        'navigation-menus',
        'seo-meta',
        'seo-redirects',
        'search-query-log',
      ],
    },
    {
      id: 'support',
      labelKey: 'relationships.groups.support',
      tabIds: ['support-tickets', 'webhooks', 'webhook-deliveries'],
    },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('tenant', this.tenant()?.id));
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly actions = createTenantActions(this.tenantsApi, this.i18n);
  private readonly dialog = inject(MatDialog);

  readonly tenantsShowPermission = TENANT_PERMISSIONS.show;
  readonly tenantsUpdatePermission = TENANT_PERMISSIONS.update;
  readonly tenantsDestroyPermission = TENANT_PERMISSIONS.destroy;
  readonly tenantSettingsShowPermission = TENANT_SETTINGS_PERMISSIONS.show;

  private readonly detail = createDetailPage<Tenant>({
    route: this.route,
    fetch: (id) => this.tenantsApi.show(id),
    // Pre-controller behavior: a failed refresh replaces the visible record
    // with the error state instead of keeping stale content.
    errorReplacesContent: true,
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  /** The controller's `record`, aliased to this page's public `tenant()` name. */
  readonly tenant = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly togglingId = this.actions.togglingId;
  readonly activeLabels = this.actions.activeLabels;
  readonly typeLabels = translatedComputed(() => tenantTypeLabels(this.i18n));
  readonly initials = computed(() => personInitials(this.tenant()?.name ?? ''));
  readonly canToggleActive = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.tenantsUpdatePermission),
  );
  readonly canArchive = computed(
    () =>
      this.canToggleActive() &&
      this.permissions.has(this.session.admin()?.role, this.tenantsDestroyPermission),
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

  confirmArchive(tenant: Tenant): void {
    this.actions.confirmArchive(tenant, {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  openSupport(tenant: Tenant): void {
    if (!tenant.support_sessions_enabled) return;
    this.dialog.open(TenantSupportDialogComponent, {
      data: { id: tenant.id, name: tenant.name },
      disableClose: true,
      panelClass: 'app-dialog-panel',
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

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
