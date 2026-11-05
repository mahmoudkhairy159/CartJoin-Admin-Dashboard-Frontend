import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { AdminNotification } from '../../models/notification.model';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-notification-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RelativeDateComponent, SummaryStripComponent, TranslatePipe],
  templateUrl: './notification-detail-summary.component.html',
})
export class NotificationDetailSummaryComponent {
  readonly record = input.required<AdminNotification>();
  readonly channelLabel = input.required<string>();
  readonly audienceLabel = input.required<string>();
  readonly emptyValue = input.required<string>();
}
