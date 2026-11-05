import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { ShippingProvider } from '@domain/models/shipping-provider.model';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-shipping-provider-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SummaryStripComponent, TranslatePipe, StatusChipComponent],
  templateUrl: './shipping-provider-detail-summary.component.html',
})
export class ShippingProviderDetailSummaryComponent {
  readonly record = input.required<ShippingProvider>();
  readonly statusLabels = input.required<Readonly<Record<string | number, string>>>();
  readonly activeTenantCount = input.required<string>();
  readonly labelCount = input.required<string>();
}
