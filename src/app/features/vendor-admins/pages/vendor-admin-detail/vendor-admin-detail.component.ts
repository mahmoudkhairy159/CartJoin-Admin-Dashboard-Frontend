import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { DatePipe } from '@angular/common';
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
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { vendorRoleLabel } from '@features/vendor-roles/vendor-role-label';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { PageStatus } from '@shared/utils/page-status';
import { personInitials } from '@shared/utils/person-initials';
import { numericRouteId } from '@shared/utils/route-params';
import { createVendorAdminActions } from '../../vendor-admin-actions';
import { VENDOR_ADMIN_PERMISSIONS } from '../../vendor-admins.permissions';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';

@Component({
  selector: 'app-vendor-admin-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    DatePipe,
    RouterLink,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './vendor-admin-detail.component.html',
})
export class VendorAdminDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly adminsApi = inject(VendorAdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actions = createVendorAdminActions(this.adminsApi);

  readonly updatePermission = VENDOR_ADMIN_PERMISSIONS.update;
  readonly destroyPermission = VENDOR_ADMIN_PERMISSIONS.destroy;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly admin = signal<VendorAdmin | null>(null);
  readonly contextVendorId = signal<number | null>(null);
  readonly scopeQueryParams = computed(() => {
    const vendorId = this.contextVendorId();
    return vendorId ? { vendorId } : null;
  });
  readonly initials = computed(() => personInitials(this.admin()?.name ?? ''));
  readonly activeLabels = computed<Readonly<Record<0 | 1, string>>>(() => ({
    0: this.i18n.instant('vendorAdmins.status.inactive'),
    1: this.i18n.instant('vendorAdmins.status.active'),
  }));

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.contextVendorId.set(
        positiveIntegerQueryValue(this.route.snapshot.queryParamMap.get('vendorId')) ?? null,
      );
      this.reload();
    });
  }

  reload(): void {
    const id = numericRouteId(this.route.snapshot.paramMap.get('id'));
    if (id === null) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.admin.set(null);
      return;
    }
    const isRefresh = this.admin()?.id === id;
    this.refreshing.set(isRefresh);
    if (!isRefresh) {
      this.admin.set(null);
      this.status.set('loading');
    }
    this.adminsApi
      .show(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (admin) => {
          if (!admin) {
            this.status.set('not-found');
            this.admin.set(null);
            return;
          }
          this.admin.set(admin);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.admin.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  /** Localized role name from the nested VendorRole resource. */
  roleLabel(role: VendorAdmin['role']): string {
    return role
      ? vendorRoleLabel(role, this.i18n)
      : this.i18n.instant('vendorAdmins.detail.emptyValue');
  }

  confirmToggle(admin: VendorAdmin): void {
    const outcome = { onSuccess: () => this.reload() };
    if (admin.is_active === 1) {
      this.actions.confirmDeactivate(admin, outcome);
    } else {
      this.actions.confirmActivate(admin, outcome);
    }
  }

  confirmRestore(admin: VendorAdmin): void {
    this.actions.confirmRestore(admin, { onSuccess: () => this.reload() });
  }

  confirmDelete(admin: VendorAdmin): void {
    this.actions.confirmDelete(admin, {
      onSuccess: () => this.navigateToList(),
      onError: (error) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.admin.set(null);
          return true;
        }
        return false;
      },
    });
  }

  backToList(): void {
    this.navigateToList();
  }

  value(value: string | number | null | undefined): string | number {
    return value ?? this.i18n.instant('vendorAdmins.detail.emptyValue');
  }

  private navigateToList(): void {
    const queryParams = this.scopeQueryParams();
    void (queryParams
      ? this.router.navigate(['/vendor-admins'], { queryParams })
      : this.router.navigate(['/vendor-admins']));
  }
}
