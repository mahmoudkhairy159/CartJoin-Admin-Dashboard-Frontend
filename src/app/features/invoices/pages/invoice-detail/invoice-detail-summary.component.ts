import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { Invoice } from '@domain/models/invoice.model';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';

/** Presentational summary: all values are supplied by the existing detail view model. */
@Component({
  selector: 'app-invoice-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RelativeDateComponent, SummaryStripComponent, TranslatePipe, StatusChipComponent],
  templateUrl: './invoice-detail-summary.component.html',
})
export class InvoiceDetailSummaryComponent {
  readonly record = input.required<Invoice>();
  readonly total = input.required<string>();
  readonly currency = input<string | null>(null);
  readonly statusLabels = input.required<Readonly<Record<string | number, string>>>();
  readonly statusTone = input.required<StatusChipVariant>();
  readonly emptyValue = input.required<string>();
}
