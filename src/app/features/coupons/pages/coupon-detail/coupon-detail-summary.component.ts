import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { Coupon } from '@domain/models/coupon.model';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-coupon-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RelativeDateComponent, SummaryStripComponent, TranslatePipe],
  templateUrl: './coupon-detail-summary.component.html',
})
export class CouponDetailSummaryComponent {
  readonly record = input.required<Coupon>();
  readonly valueDisplay = input.required<string>();
  readonly currencyCode = input.required<string | null>();
}
