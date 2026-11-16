import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Vendor } from '@domain/models/vendor.model';
import { VENDOR_ADMIN_FILTER_SPEC } from '@features/vendor-admins/models/vendor-admin-filters.model';
import { VENDOR_ADMIN_PERMISSIONS } from '@features/vendor-admins/vendor-admins.permissions';
import { VENDOR_ADDRESS_FILTER_SPEC } from '@features/vendor-addresses/models/vendor-address-filters.model';
import { VENDOR_ADDRESS_PERMISSIONS } from '@features/vendor-addresses/vendor-addresses.permissions';
import { VENDOR_DOCUMENT_FILTER_SPEC } from '@features/vendor-documents/models/vendor-document-filters.model';
import { VENDOR_DOCUMENT_PERMISSIONS } from '@features/vendor-documents/vendor-documents.permissions';
import { VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC } from '@features/vendor-payout-accounts/models/vendor-payout-account-filters.model';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '@features/vendor-payout-accounts/vendor-payout-accounts.permissions';
import { VENDOR_ROLE_FILTER_SPEC } from '@features/vendor-roles/models/vendor-role-filters.model';
import { VENDOR_ROLE_PERMISSIONS } from '@features/vendor-roles/vendor-roles.permissions';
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
import { createDetailPage } from '@shared/utils/detail-page';
import { personInitials } from '@shared/utils/person-initials';
import { VendorTenantsSummaryComponent } from '../../components/vendor-tenants-summary/vendor-tenants-summary.component';
import { VendorAdminsTabComponent } from './tabs/vendor-admins-tab/vendor-admins-tab.component';
import { VendorAddressesTabComponent } from './tabs/vendor-addresses-tab/vendor-addresses-tab.component';
import { VendorDocumentsTabComponent } from './tabs/vendor-documents-tab/vendor-documents-tab.component';
import { VendorPayoutAccountsTabComponent } from './tabs/vendor-payout-accounts-tab/vendor-payout-accounts-tab.component';
import { VendorRolesTabComponent } from './tabs/vendor-roles-tab/vendor-roles-tab.component';
import { createVendorActions } from '../../vendor-actions';
import { VENDOR_PERMISSIONS } from '../../vendors.permissions';
import { VendorsApiService } from '../../services/vendors-api.service';

@Component({
  selector: 'app-vendor-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    SummaryStripComponent,
    TranslatePipe,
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
    VendorAdminsTabComponent,
    VendorAddressesTabComponent,
    VendorDocumentsTabComponent,
    VendorPayoutAccountsTabComponent,
    VendorRolesTabComponent,
    VendorTenantsSummaryComponent,
  ],
  templateUrl: './vendor-detail.component.html',
})
export class VendorDetailComponent {
  readonly tabGroups = [
    { id: 'overview', labelKey: 'relationships.groups.overview', tabIds: ['overview'] },
    { id: 'team', labelKey: 'relationships.groups.team', tabIds: ['admins', 'roles'] },
    {
      id: 'compliance',
      labelKey: 'relationships.groups.compliance',
      tabIds: ['documents', 'payout-accounts', 'addresses'],
    },
    {
      id: 'marketplaces',
      labelKey: 'relationships.groups.marketplaces',
      tabIds: ['tenant-vendors', 'tenants'],
    },
    {
      id: 'catalog',
      labelKey: 'relationships.groups.catalog',
      tabIds: ['products', 'inventory-balances'],
    },
    { id: 'orders', labelKey: 'relationships.groups.orders', tabIds: ['orders', 'shipments'] },
    {
      id: 'finance',
      labelKey: 'relationships.groups.finance',
      tabIds: ['commissions', 'commission-adjustments', 'settlements', 'payouts'],
    },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('vendor', this.vendor()?.id));
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly actions = createVendorActions(this.vendorsApi, this.i18n);

  readonly vendorsUpdatePermission = VENDOR_PERMISSIONS.update;
  readonly vendorsDestroyPermission = VENDOR_PERMISSIONS.destroy;

  private readonly detail = createDetailPage<Vendor>({
    route: this.route,
    fetch: (id) => this.vendorsApi.show(id),
    // Pre-controller behavior: a failed refresh replaces the visible record
    // with the error state instead of keeping stale content.
    errorReplacesContent: true,
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  /** The controller's `record`, aliased to this page's public `vendor()` name. */
  readonly vendor = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly togglingId = this.actions.togglingId;
  readonly activeLabels = this.actions.activeLabels;
  readonly initials = computed(() => personInitials(this.vendor()?.name ?? ''));
  readonly canToggleActive = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.vendorsUpdatePermission),
  );

  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'vendors.tabs.overview', icon: 'ri-store-2-line' },
    {
      id: 'admins',
      labelKey: 'vendorAdmins.tab.title',
      icon: 'ri-user-star-line',
      permission: VENDOR_ADMIN_PERMISSIONS.show,
    },
    {
      id: 'roles',
      labelKey: 'vendorRoles.tab.title',
      icon: 'ri-user-settings-line',
      permission: VENDOR_ROLE_PERMISSIONS.show,
    },
    {
      id: 'documents',
      labelKey: 'vendorDocuments.tab.title',
      icon: 'ri-file-list-3-line',
      permission: VENDOR_DOCUMENT_PERMISSIONS.show,
    },
    {
      id: 'payout-accounts',
      labelKey: 'vendorPayoutAccounts.tab.title',
      icon: 'ri-bank-card-line',
      permission: VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.show,
    },
    {
      id: 'addresses',
      labelKey: 'vendorAddresses.tab.title',
      icon: 'ri-map-pin-line',
      permission: VENDOR_ADDRESS_PERMISSIONS.show,
    },
  ];
  readonly embeddedListFilterSpecs = [
    VENDOR_ADMIN_FILTER_SPEC,
    VENDOR_ROLE_FILTER_SPEC,
    VENDOR_DOCUMENT_FILTER_SPEC,
    VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC,
    VENDOR_ADDRESS_FILTER_SPEC,
  ];

  confirmDelete(vendor: Vendor): void {
    this.actions.confirmDelete(vendor, {
      onSuccess: () => void this.router.navigate(['/vendors']),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmToggleActive(vendor: Vendor, event: MouseEvent): void {
    this.actions.confirmToggleActive(vendor, event, {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  backToList(): void {
    void this.router.navigate(['/vendors']);
  }

  activeStateLabel(vendor: Vendor): string {
    return this.activeLabels()[vendor.is_active];
  }

  value(value: string | null | undefined): string {
    return value || this.i18n.instant('vendors.detail.emptyValue');
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
