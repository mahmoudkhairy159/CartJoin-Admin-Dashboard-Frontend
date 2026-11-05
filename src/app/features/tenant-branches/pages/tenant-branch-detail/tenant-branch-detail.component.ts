import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { auditEntityType } from '@shared/utils/entity-destinations';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { BranchAddressTypeLabels } from '@domain/enums/branch-address-type';
import { TenantBranch } from '@domain/models/tenant-branch.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LocationMapComponent } from '@shared/components/location-picker/location-map.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { TENANT_BRANCH_PERMISSIONS } from '../../tenant-branches.permissions';
import { createTenantBranchActions } from '../../tenant-branch-actions';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { createDetailPage } from '@shared/utils/detail-page';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';

/** One locale's address text, ready to render. */
interface LocalizedAddress {
  locale: string;
  address: string;
}

@Component({
  selector: 'app-tenant-branch-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    KeyValuePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LocationMapComponent,
    UserInfoComponent,
  ],
  templateUrl: './tenant-branch-detail.component.html',
  styleUrl: './tenant-branch-detail.component.scss',
})
export class TenantBranchDetailComponent {
  readonly auditEntityType = auditEntityType;
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly actions = createTenantBranchActions(this.branchesApi);

  readonly branchesUpdatePermission = TENANT_BRANCH_PERMISSIONS.update;
  readonly branchesDestroyPermission = TENANT_BRANCH_PERMISSIONS.destroy;

  /**
   * Read once at init from the list's scope query — the detail page is
   * tenant-agnostic, but "back to list" must land on the same scope.
   */
  readonly contextTenantId = signal<number | null>(
    positiveIntegerQueryValue(this.route.snapshot?.queryParamMap?.get('tenantId')) ?? null,
  );

  private readonly detail = createDetailPage<TenantBranch>({
    route: this.route,
    fetch: (id) => this.branchesApi.show(id),
    // Pre-controller behavior: a failed refresh replaces the visible record
    // with the error state instead of keeping stale content.
    errorReplacesContent: true,
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  /** The controller's `record`, aliased to this page's public `branch()` name. */
  readonly branch = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly scopeQueryParams = computed(() => {
    const tenantId = this.contextTenantId();
    return tenantId ? { tenantId } : null;
  });

  /**
   * "Country / State / City", from the names the platform now resolves
   * alongside the ids.
   *
   * Levels that are unset — or that point at a record which has since been
   * deleted, where the relation loads empty and the name comes back `null` —
   * are dropped rather than rendered as a placeholder, so a partially-filled
   * address reads as "Egypt" rather than "Egypt / — / —". Returns `null` when
   * nothing resolved, which collapses the row entirely.
   */
  readonly geographyLabel = computed(() => {
    const address = this.branch()?.address;
    if (!address) {
      return null;
    }

    const parts = [address.country?.name, address.state?.name, address.city?.name].filter(
      (part): part is string => typeof part === 'string' && part.trim() !== '',
    );

    return parts.length > 0 ? parts.join(' / ') : null;
  });

  readonly addressTypeLabel = computed(() => {
    const address = this.branch()?.address;
    if (!address) {
      return null;
    }
    return (
      address.type_label ??
      (address.type === null || address.type === undefined
        ? null
        : BranchAddressTypeLabels[address.type])
    );
  });

  /**
   * The address text per locale. Both are shown side by side rather than only
   * the active locale's: an operator moderating a tenant needs to see that the
   * Arabic address was actually filled in.
   */
  readonly localizedAddresses = computed<readonly LocalizedAddress[]>(() => {
    const translations = this.branch()?.address?.translations;
    if (!translations) {
      return [];
    }

    return Object.entries(translations)
      .filter(([, fields]) => Boolean(fields?.address))
      .map(([locale, fields]) => ({
        locale,
        address: fields?.address ?? '',
      }));
  });

  confirmDelete(branch: TenantBranch): void {
    this.actions.confirmDelete(branch, {
      onSuccess: () => this.navigateToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  backToList(): void {
    this.navigateToList();
  }

  private navigateToList(): void {
    const queryParams = this.scopeQueryParams();
    void (queryParams
      ? this.router.navigate(['/tenant-branches'], { queryParams })
      : this.router.navigate(['/tenant-branches']));
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
