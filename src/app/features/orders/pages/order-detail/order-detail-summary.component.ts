import { formatMoney } from '@shared/utils/money-format';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { Order } from '@domain/models/order.model';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-order-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SummaryStripComponent, TranslatePipe],
  templateUrl: './order-detail-summary.component.html',
})
export class OrderDetailSummaryComponent {
  readonly formatMoney = formatMoney;
  readonly record = input.required<Order>();
  readonly unitCount = input.required<number | null>();
  readonly emptyValue = input.required<string>();
}
