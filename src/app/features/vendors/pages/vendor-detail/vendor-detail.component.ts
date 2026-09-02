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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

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
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { personInitials } from '@shared/utils/person-initials';
import { numericRouteId } from '@shared/utils/route-params';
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
    LocalDateTimePipe,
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
  readonly relatedTabs = computed(() => relatedDetailTabs('vendor', this.vendor()?.id));
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actions = createVendorActions(this.vendorsApi, this.i18n);
  private readonly reloadRequest = new Subject<void>();

  readonly vendorsUpdatePermission = VENDOR_PERMISSIONS.update;
  readonly vendorsDestroyPermission = VENDOR_PERMISSIONS.destroy;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly vendor = signal<Vendor | null>(null);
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

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.vendor.set(null);
            return EMPTY;
          }
          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.loadVendor(id)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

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

  private loadVendor(id: number) {
    const isRefresh = this.vendor()?.id === id;
    this.refreshing.set(isRefresh);
    if (!isRefresh) {
      this.vendor.set(null);
      this.status.set('loading');
    }

    return this.vendorsApi.show(id).pipe(
      tap((vendor) => {
        if (!vendor) {
          this.status.set('not-found');
          this.vendor.set(null);
          return;
        }
        this.vendor.set(vendor);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.vendor.set(null);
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
      this.vendor.set(null);
      return true;
    }
    return false;
  }
}
