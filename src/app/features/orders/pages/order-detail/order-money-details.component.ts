import { formatMoney } from '@shared/utils/money-format';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Order } from '@domain/models/order.model';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { MoneySummaryComponent } from '@shared/components/money-summary/money-summary.component';

@Component({
  selector: 'app-order-money-details',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DetailSectionComponent, MoneySummaryComponent],
  templateUrl: './order-money-details.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderMoneyDetailsComponent {
  readonly formatMoney = formatMoney;
  readonly record = input.required<Order>();
}
