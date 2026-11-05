import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { Shipment } from '@domain/models/shipment.model';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-shipment-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SummaryStripComponent, TranslatePipe, EntityLinkComponent],
  templateUrl: './shipment-detail-summary.component.html',
})
export class ShipmentDetailSummaryComponent {
  readonly record = input.required<Shipment>();
  readonly emptyValue = input.required<string>();
}
