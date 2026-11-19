import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { TranslatePipe } from '@ngx-translate/core';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { CodException, CodExceptionPage } from './cod-exception.model';
import { OperationsApiService } from './operations-api.service';

interface StorePage {
  tenantId: number;
  page: number;
}

type Response = (StorePage & { data: CodExceptionPage }) | (StorePage & { error: string });

@Component({
  selector: 'app-cod-exceptions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    LocalDateTimePipe,
    MatButtonModule,
    TranslatePipe,
  ],
  templateUrl: './cod-exceptions.component.html',
  styleUrl: './operations.component.scss',
})
export class CodExceptionsComponent {
  private readonly api = inject(OperationsApiService);
  private readonly i18n = inject(I18nService);
  readonly tenantId = input.required<number | null>();
  private readonly response = signal<Response | null>(null);
  private readonly refreshVersion = signal(0);
  readonly page = linkedSignal({ source: this.tenantId, computation: () => 1 });
  private readonly current = computed(() => {
    const response = this.response();
    return response && response.tenantId === this.tenantId() && response.page === this.page()
      ? response
      : null;
  });
  readonly data = computed(() => {
    const response = this.current();
    return response && 'data' in response ? response.data : null;
  });
  readonly error = computed(() => {
    const response = this.current();
    return response && 'error' in response ? response.error : '';
  });
  readonly columns = translatedComputed<readonly DataTableColumn<CodException>[]>(() => [
    { key: 'statement_reference', header: this.i18n.instant('operations.codStatements.statement') },
    { key: 'tracking_number', header: this.i18n.instant('operations.codStatements.tracking') },
    { key: 'expected_amount', header: this.i18n.instant('operations.codStatements.expected') },
    { key: 'transfer_amount', header: this.i18n.instant('operations.codStatements.transferred') },
    { key: 'variance_amount', header: this.i18n.instant('operations.codStatements.variance') },
    { key: 'reason', header: this.i18n.instant('operations.codStatements.reasonLabel') },
    { key: 'created_at', header: this.i18n.instant('operations.observed') },
    { key: 'links', header: this.i18n.instant('operations.sourceRecord') },
  ]);

  constructor() {
    effect((onCleanup) => {
      const tenantId = this.tenantId();
      const page = this.page();
      this.refreshVersion();
      this.response.set(null);
      if (tenantId === null) return;

      const subscription = this.api.codStatementExceptions(tenantId, page).subscribe({
        next: (data) =>
          this.response.set(
            data ? { tenantId, page, data } : { tenantId, page, error: 'errors.generic' },
          ),
        error: (error: ApiError) =>
          this.response.set({ tenantId, page, error: error.message || 'errors.generic' }),
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  changePage(page: number): void {
    const tenantId = this.tenantId();
    const result = this.data();
    if (tenantId === null || !result || page < 1 || page > result.pagination.last_page) return;
    this.page.set(page);
  }

  reload(): void {
    this.refreshVersion.update((version) => version + 1);
  }
}
