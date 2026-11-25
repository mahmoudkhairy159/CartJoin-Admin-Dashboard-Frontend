import { formatMoney } from '@shared/utils/money-format';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { Payment } from '@domain/models/payment.model';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-payment-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SummaryStripComponent, TranslatePipe],
  templateUrl: './payment-detail-summary.component.html',
})
export class PaymentDetailSummaryComponent {
  readonly formatMoney = formatMoney;
  readonly record = input.required<Payment>();
  readonly providerLabel = input.required<string>();
}
