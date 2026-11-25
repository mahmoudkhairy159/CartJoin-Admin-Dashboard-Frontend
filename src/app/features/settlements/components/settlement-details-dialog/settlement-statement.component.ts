import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import {
  SettlementLineType,
  SettlementLineTypeLabels,
  SettlementLineTypeValues,
} from '@domain/enums/settlement-line-type';
import {
  DataTableComponent,
  DataTableColumn,
  DataTablePageEvent,
} from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { SkeletonComponent } from '@shared/components/skeleton/skeleton.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { ENTITY_DESTINATIONS, EntityType } from '@shared/utils/entity-destinations';
import { SettlementDetail, SettlementLine } from '../../models/settlement-detail.model';
import { SettlementsApiService } from '../../services/settlements-api.service';

/** Tagus dt-tasks table inside the existing info-card port; each read has independent state. */
@Component({
  selector: 'app-settlement-statement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    TranslatePipe,
    MatFormFieldModule,
    MatSelectModule,
    InfoCardComponent,
    DataTableComponent,
    DataTableCellDirective,
    EntityLinkComponent,
    RelativeDateComponent,
    StatusChipComponent,
    SkeletonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
  ],
  template: `
    <app-info-card [title]="'settlements.statement.breakdown' | translate">
      @if (detailLoading()) {
        <app-skeleton />
      } @else if (detailError()) {
        <app-error-state
          [title]="detailError() | translate"
          [message]="''"
          [retryLabel]="'actions.retry' | translate"
          (retry)="retryDetail()"
        />
      } @else if (detail(); as statement) {
        <p>
          <app-bidi-translate
            key="settlements.statement.count"
            [params]="{ count: statement.lines_count }"
          />
        </p>
        <dl class="statement-summary">
          @for (summary of summaries(); track summary.line_type) {
            <div>
              <dt>{{ typeLabels()[summary.line_type] }}</dt>
              <dd>
                <bdi
                  dir="ltr"
                  class="app-money"
                  [class.statement-negative]="summary.amount.startsWith('-')"
                  >{{ summary.amount }}
                  <span class="app-money__currency">{{
                    statement.currency_code || currencyCode()
                  }}</span></bdi
                >
              </dd>
            </div>
          }
        </dl>
      }
    </app-info-card>
    <app-info-card [title]="'settlements.statement.lines' | translate">
      <div class="tagus-form-group statement-filter">
        <label class="app-field-label" for="statement-type">{{
          'settlements.statement.type' | translate
        }}</label
        ><mat-form-field appearance="fill" subscriptSizing="dynamic">
          <mat-select
            id="statement-type"
            [value]="lineType() ?? ''"
            (selectionChange)="filterType($event.value)"
          >
            <mat-option value="">{{
              'settlements.statement.allTypes' | translate
            }}</mat-option>
            @for (type of types; track type) {
              <mat-option [value]="type">{{ typeLabels()[type] }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      @if (linesLoading()) {
        <app-skeleton [repeat]="5" />
      } @else if (linesError()) {
        <app-error-state
          [title]="linesError() | translate"
          [message]="''"
          [retryLabel]="'actions.retry' | translate"
          (retry)="retryLines()"
        />
      } @else if (!lines()?.items?.length) {
        <app-empty-state [title]="'settlements.statement.empty' | translate" />
      } @else {
        <div class="app-dialog-table-scroll">
          <app-data-table
            [columns]="columns()"
            [data]="lines()"
            [compact]="true"
            [tableLabel]="'settlements.statement.lines' | translate"
            [pageSizeOptions]="[15, 25, 50, 100]"
            (pageChange)="changePage($event)"
          >
            <ng-template appDataTableCell="effective_at" let-line>
              <app-relative-date [value]="line.effective_at" />
            </ng-template>
            <ng-template appDataTableCell="line_type" let-line>
              <app-status-chip
                [value]="line.line_type"
                [labelMap]="typeLabels()"
                variant="neutral"
              />
            </ng-template>
            <ng-template appDataTableCell="source" let-line>
              @if (sourceDestination(line); as destination) {
                <app-entity-link [type]="destination" [id]="line.source_id"
                  ><bdi dir="auto" class="app-reference-ellipsis" [title]="sourceLabel(line)">{{
                    sourceLabel(line)
                  }}</bdi></app-entity-link
                >
              } @else {
                <bdi dir="auto" class="app-reference-ellipsis" [title]="sourceLabel(line)">{{
                  sourceLabel(line)
                }}</bdi>
              }
            </ng-template>
            <ng-template appDataTableCell="description" let-line
              ><span class="statement-description" [title]="line.description || ''">{{
                line.description
              }}</span></ng-template
            >
            <ng-template appDataTableCell="amount" let-line>
              <bdi
                dir="ltr"
                class="app-money"
                [class.statement-negative]="line.amount.startsWith('-')"
                >{{ line.amount }}
                <span class="app-money__currency">{{
                  line.currency?.code || detail()?.currency_code || currencyCode()
                }}</span></bdi
              >
            </ng-template>
          </app-data-table>
        </div>
      }
    </app-info-card>
  `,
  styles: `
    :host {
      display: grid;
      gap: 16px;
      margin-block-start: 20px;
      min-width: 0;
    }
    .statement-summary {
      margin: 0;
    }
    .statement-summary > div {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding-block: 8px;
    }
    dt {
      overflow-wrap: break-word;
    }
    dd {
      margin: 0;
      text-align: end;
    }
    .statement-negative {
      color: var(--dangerColor);
    }
    .statement-filter {
      max-inline-size: 240px;
      margin-block-end: 16px;
    }
    .statement-description {
      display: block;
      max-inline-size: 240px;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
    .app-money {
      white-space: nowrap;
    }
    .statement-summary {
      padding-inline-end: 12px;
    }
    mat-form-field {
      max-width: 100%;
    }
  `,
})
export class SettlementStatementComponent {
  readonly settlementId = input.required<number>();
  readonly currencyCode = input<string | null>(null);
  readonly detailLoaded = output<SettlementDetail>();
  private readonly api = inject(SettlementsApiService);
  private readonly i18n = inject(I18nService);
  readonly detail = signal<SettlementDetail | null>(null);
  readonly lines = signal<Paginated<SettlementLine> | null>(null);
  readonly detailLoading = signal(true);
  readonly linesLoading = signal(true);
  readonly detailError = signal('');
  readonly linesError = signal('');
  readonly lineType = signal<SettlementLineType | null>(null);
  readonly paging = signal<DataTablePageEvent>({ page: 1, per_page: 15 });
  private readonly detailAttempt = signal(0);
  private readonly linesAttempt = signal(0);
  readonly types = SettlementLineTypeValues;
  readonly typeLabels = computed(() => {
    this.i18n.language();
    this.i18n.catalogueVersion();
    return withEnumColors(
      SettlementLineType,
      Object.fromEntries(
        this.types.map((type) => [
          type,
          this.i18n.instant('settlements.statement.types.' + SettlementLineTypeLabels[type]),
        ]),
      ),
    );
  });
  // Decimal strings remain strings, including zero detection; no numeric conversion.
  readonly summaries = computed(
    () => this.detail()?.lines_summary.filter((row) => /[1-9]/.test(row.amount)) ?? [],
  );
  readonly columns = computed<readonly DataTableColumn<SettlementLine>[]>(() => {
    this.i18n.language();
    this.i18n.catalogueVersion();
    return [
      { key: 'effective_at', header: this.i18n.instant('settlements.statement.effectiveDate') },
      { key: 'line_type', header: this.i18n.instant('settlements.statement.type') },
      { key: 'source', header: this.i18n.instant('settlements.statement.source') },
      { key: 'description', header: this.i18n.instant('settlements.statement.description') },
      { key: 'amount', header: this.i18n.instant('settlements.statement.amount'), align: 'end' },
    ];
  });

  constructor() {
    effect((onCleanup) => {
      const id = this.settlementId();
      this.detailAttempt();
      this.detailLoading.set(true);
      this.detailError.set('');
      const subscription = this.api.getSettlement(id).subscribe({
        next: (detail) => {
          this.detailLoading.set(false);
          if (!detail) {
            this.detailError.set('settlements.statement.error');
            return;
          }
          this.detail.set(detail);
          this.detailLoaded.emit(detail);
        },
        error: (error) => {
          this.detailLoading.set(false);
          this.detailError.set(this.errorKey(error));
        },
      });
      onCleanup(() => subscription.unsubscribe());
    });
    effect((onCleanup) => {
      const id = this.settlementId();
      const query = { ...this.paging(), lineType: this.lineType() ?? undefined };
      this.linesAttempt();
      this.linesLoading.set(true);
      this.linesError.set('');
      const subscription = this.api.listSettlementLines(id, query).subscribe({
        next: (lines) => {
          this.linesLoading.set(false);
          if (!lines) {
            this.linesError.set('settlements.statement.error');
            return;
          }
          this.lines.set(lines);
        },
        error: (error) => {
          this.linesLoading.set(false);
          this.linesError.set(this.errorKey(error));
        },
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  retryDetail(): void {
    this.detailAttempt.update((value) => value + 1);
  }
  retryLines(): void {
    this.linesAttempt.update((value) => value + 1);
  }
  changePage(page: DataTablePageEvent): void {
    this.paging.set(page);
  }
  filterType(type: SettlementLineType | ''): void {
    this.lineType.set(type === '' ? null : type);
    this.paging.update((page) => ({ ...page, page: 1 }));
  }

  sourceLabel(line: SettlementLine): string {
    // Never render raw morph types or a PHP class accidentally supplied as a label.
    return line.source_label && !line.source_label.includes('\\') ? line.source_label : '—';
  }

  sourceDestination(line: SettlementLine): EntityType | null {
    const type = line.source_type;
    if (!type) return null;
    // Settlement lines store a short source kind ('commission', 'adjustment',
    // 'carry_forward'); kinds with a detail page link, the rest stay plain text.
    return Object.hasOwn(ENTITY_DESTINATIONS, type) ? (type as EntityType) : null;
  }

  private errorKey(error: { statusCode?: number; status?: number }): string {
    return (error.statusCode ?? error.status) === 404
      ? 'settlements.statement.notFound'
      : 'settlements.statement.error';
  }
}
