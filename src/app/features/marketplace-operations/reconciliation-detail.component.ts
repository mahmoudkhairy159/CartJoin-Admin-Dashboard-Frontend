import { formatMoney } from '@shared/utils/money-format';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { OperationsApiService } from './operations-api.service';
import { ReconciliationCase, ReconciliationSelection } from './reconciliation.models';

@Component({
  selector: 'app-reconciliation-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    TranslatePipe,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './reconciliation-detail.component.html',
  styleUrl: './operations.component.scss',
})
export class ReconciliationDetailComponent {
  readonly formatMoney = formatMoney;
  private readonly api = inject(OperationsApiService);
  readonly selection = input.required<ReconciliationSelection>();
  readonly closed = output<void>();
  readonly record = signal<ReconciliationCase | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  private readonly reloadVersion = signal(0);

  constructor() {
    let previousSelection: ReconciliationSelection | undefined;
    effect((onCleanup) => {
      const selected = this.selection();
      this.reloadVersion();
      if (
        previousSelection?.queue !== selected.queue ||
        previousSelection.id !== selected.id ||
        previousSelection.tenantId !== selected.tenantId
      ) {
        this.record.set(null);
      }
      previousSelection = selected;
      this.loading.set(true);
      this.loadError.set(false);
      const request = this.api.reconciliationDetail(selected).subscribe({
        next: (record) => {
          if (selected !== this.selection()) return;
          this.loading.set(false);
          if (record?.id !== selected.id || record.tenant_id !== selected.tenantId) {
            this.record.set(null);
            this.loadError.set(true);
            return;
          }
          this.record.set(record);
        },
        error: () => {
          if (selected !== this.selection()) return;
          this.loading.set(false);
          this.record.set(null);
          this.loadError.set(true);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  reload(): void {
    this.reloadVersion.update((value) => value + 1);
  }
}
