import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { VendorTenantRelationship } from '@domain/models/vendor.model';
import { CardListComponent } from '@shared/components/card-list/card-list.component';
import { CardListItemDirective } from '@shared/components/card-list/card-list-item.directive';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';

/**
 * Read-only roster of the tenants a vendor is approved onto, from the
 * `tenant_vendors` rows `VendorController::showWith()` eager-loads with tenant
 * names for a compact marketplace roster. Rendered on the shared
 * `app-card-list` roster chrome — grid, card surface, empty state, hint and
 * the `.app-card-list__*` item classes are the primitive's; only the header
 * layout is feature SCSS.
 *
 * Deliberately not editable: the approval state machine (approve / suspend /
 * reject / pending / commission) lives on `/tenant-vendors` behind its own
 * `tenant-vendors.*` permissions, so each row links out instead of mutating
 * here (vendors.md Constraint 7).
 *
 * Mutations remain on the Tenant-Vendors feature; this panel is a high-signal
 * read surface with links to both the association workflow and tenant detail.
 */
@Component({
  selector: 'app-vendor-tenants-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    CardListComponent,
    CardListItemDirective,
    EntityLinkComponent,
    RouterLink,
    StatusChipComponent,
    TranslatePipe,
    LocalDateTimePipe,
  ],
  templateUrl: './vendor-tenants-summary.component.html',
  styleUrl: './vendor-tenants-summary.component.scss',
})
export class VendorTenantsSummaryComponent {
  private readonly i18n = inject(I18nService);

  readonly relationships = input<readonly VendorTenantRelationship[]>([]);

  /** Approved first, then pending, suspended, rejected — most useful on top. */
  readonly ordered = computed(() =>
    [...this.relationships()].sort(
      (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
    ),
  );

  readonly statusLabels = translatedComputed<Readonly<Record<TenantVendorStatus, string>>>(() =>
    withEnumColors(TenantVendorStatus, {
      [TenantVendorStatus.PENDING]: this.i18n.instant('vendors.tenantVendors.status.PENDING'),
      [TenantVendorStatus.APPROVED]: this.i18n.instant('vendors.tenantVendors.status.APPROVED'),
      [TenantVendorStatus.SUSPENDED]: this.i18n.instant('vendors.tenantVendors.status.SUSPENDED'),
      [TenantVendorStatus.REJECTED]: this.i18n.instant('vendors.tenantVendors.status.REJECTED'),
    }),
  );

  /** Chip tone per state; approved reads as positive, rejected as danger. */
  statusVariant(status: TenantVendorStatus): StatusChipVariant {
    return STATUS_VARIANT[status] ?? 'neutral';
  }

  relationshipLink(relationship: VendorTenantRelationship): readonly unknown[] {
    return ['/tenant-vendors', relationship.id];
  }

  /**
   * `commission_percentage` is `DECIMAL(10,2)` — rendered as the string the API
   * sent, never parsed into a float (CLAUDE.md rule 6).
   */
  commission(relationship: VendorTenantRelationship): string | null {
    return relationship.commission_percentage;
  }
}

const STATUS_ORDER: readonly TenantVendorStatus[] = [
  TenantVendorStatus.APPROVED,
  TenantVendorStatus.PENDING,
  TenantVendorStatus.SUSPENDED,
  TenantVendorStatus.REJECTED,
];

const STATUS_VARIANT: Readonly<Record<TenantVendorStatus, StatusChipVariant>> = {
  [TenantVendorStatus.APPROVED]: 'success',
  [TenantVendorStatus.PENDING]: 'warning',
  [TenantVendorStatus.SUSPENDED]: 'danger',
  [TenantVendorStatus.REJECTED]: 'danger',
};
