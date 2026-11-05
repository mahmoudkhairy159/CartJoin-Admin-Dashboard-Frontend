import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { ReturnRequest } from '@domain/models/return.model';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-return-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SummaryStripComponent, TranslatePipe, StatusChipComponent],
  templateUrl: './return-detail-summary.component.html',
})
export class ReturnDetailSummaryComponent {
  readonly record = input.required<ReturnRequest>();
  readonly statusLabels = input.required<Readonly<Record<string | number, string>>>();
  readonly statusTone = input.required<StatusChipVariant>();
  readonly emptyValue = input.required<string>();
}
