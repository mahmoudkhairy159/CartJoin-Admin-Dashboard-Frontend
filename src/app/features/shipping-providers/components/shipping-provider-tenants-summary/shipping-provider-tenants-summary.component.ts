import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { ShippingProviderTenantBinding } from '@domain/models/shipping-provider.model';
import { CardListComponent } from '@shared/components/card-list/card-list.component';
import { CardListItemDirective } from '@shared/components/card-list/card-list-item.directive';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';

/**
 * Read-only roster of the tenants that have activated this carrier, from the
 * `tenant_shipping_providers` rows `ShippingProviderController::showWith()`
 * eager-loads with their tenant. Rendered on the shared `app-card-list`
 * roster chrome — the grid, card surface, empty state and read-only hint are
 * the primitive's; only the header/flag layout is feature SCSS.
 *
 * Deliberately not editable, and modelled 1:1 on
 * `features/vendors/components/vendor-tenants-summary`: activation,
 * credentials and the vendor-label-purchase policy are all **tenant-guard**
 * operations (`tenant-api`, `shipping-providers.enable` /
 * `.credentials`). The platform admin owns the global registry row, not a
 * tenant's integration settings, so every row links out instead of mutating.
 *
 * SECURITY: the encrypted `credentials` blob is never serialized — the only
 * signal here is the derived `has_credentials` boolean, rendered as a chip
 * that says "configured", never as a value.
 */
@Component({
  selector: 'app-shipping-provider-tenants-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    CardListComponent,
    CardListItemDirective,
    EntityLinkComponent,
    StatusChipComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './shipping-provider-tenants-summary.component.html',
  styleUrl: './shipping-provider-tenants-summary.component.scss',
})
export class ShippingProviderTenantsSummaryComponent {
  private readonly i18n = inject(I18nService);

  readonly bindings = input<readonly ShippingProviderTenantBinding[]>([]);

  /** Active activations first — the ones actually moving parcels today. */
  readonly ordered = computed(() =>
    [...this.bindings()].sort((a, b) => b.is_active - a.is_active || a.id - b.id),
  );

  tenantLabel(binding: ShippingProviderTenantBinding): string {
    return (
      binding.tenant?.name ??
      binding.tenant?.code ??
      this.i18n.instant('shippingProviders.tenants.tenantFallback', { id: binding.tenant_id })
    );
  }

  tenantId(binding: ShippingProviderTenantBinding): number {
    return binding.tenant?.id ?? binding.tenant_id;
  }

  activeLabel(binding: ShippingProviderTenantBinding): string {
    return this.i18n.instant(
      binding.is_active === 1
        ? 'shippingProviders.tenants.active'
        : 'shippingProviders.tenants.inactive',
    );
  }

  credentialsLabel(binding: ShippingProviderTenantBinding): string {
    return this.i18n.instant(
      binding.has_credentials
        ? 'shippingProviders.tenants.credentialsSet'
        : 'shippingProviders.tenants.credentialsMissing',
    );
  }

  vendorPurchaseLabel(binding: ShippingProviderTenantBinding): string {
    return this.i18n.instant(
      binding.vendor_label_purchase_enabled === 1
        ? 'shippingProviders.tenants.vendorPurchaseOn'
        : 'shippingProviders.tenants.vendorPurchaseOff',
    );
  }
}
