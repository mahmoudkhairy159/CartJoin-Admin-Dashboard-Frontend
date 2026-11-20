import { SettlementStatementComponent } from './settlement-statement.component';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement } from '@domain/models/settlement.model';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import {
  settlementPeriodText,
  settlementStatusIsKnown,
  settlementStatusLabels,
  settlementStatusText,
  settlementStatusVariant,
} from '../../settlement-display.util';

export interface SettlementDetailsDialogData {
  settlement: Settlement;
}

@Component({
  selector: 'app-settlement-details-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SettlementStatementComponent,
    DialogShellComponent,
    ExportButtonComponent,
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
  ],
  template: `
    <app-dialog-shell
      class="app-dialog settlement-details"
      [title]="'settlements.details.title' | translate: { number: settlementNumber() }"
      closeLabel="actions.dismiss"
      (closeRequested)="close()"
      size="lg"
      icon=""
    >
      <div mat-dialog-content>
        <div class="settlement-details__cards">
          <app-info-card [title]="'settlements.details.summary' | translate">
            <ng-container infoCardRow>
              <div>
                <dt>{{ 'settlements.columns.status' | translate }}</dt>
                <dd>
                  @if (chipStatus(); as status) {
                    <app-status-chip
                      [value]="status"
                      [labelMap]="statusLabels()"
                      [variant]="statusVariant(status)"
                    />
                  } @else {
                    <bdi dir="auto">{{ statusText() }}</bdi>
                  }
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.columns.tenant' | translate }}</dt>
                <dd>
                  <app-entity-link
                    type="tenant"
                    [id]="settlement.tenant_id"
                    [name]="tenantName() ?? null"
                  />
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.columns.vendor' | translate }}</dt>
                <dd>
                  <app-entity-link
                    type="vendor"
                    [id]="settlement.vendor_id"
                    [name]="vendorName() ?? null"
                  />
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.columns.currency' | translate }}</dt>
                <dd>
                  <app-entity-link
                    type="currency"
                    [id]="settlement.currency_id"
                    [name]="currencyCode() ?? null"
                  />
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.columns.period' | translate }}</dt>
                <dd>
                  <bdi dir="ltr">{{ periodText() }}</bdi>
                </dd>
              </div>
            </ng-container>
          </app-info-card>

          <app-info-card [title]="'settlements.details.amounts' | translate">
            <ng-container infoCardRow>
              <!-- DECIMAL strings, printed exactly as the API sent them. -->
              <div>
                <dt>{{ 'settlements.columns.grossAmount' | translate }}</dt>
                <dd>
                  <bdi dir="ltr" class="app-money">{{ settlement.gross_amount }}</bdi>
                  @if (currencyCode(); as code) {
                    <bdi dir="ltr" class="app-money__currency">{{ code }}</bdi>
                  }
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.columns.commissionAmount' | translate }}</dt>
                <dd>
                  <bdi dir="ltr" class="app-money">{{ settlement.commission_amount }}</bdi>
                  @if (currencyCode(); as code) {
                    <bdi dir="ltr" class="app-money__currency">{{ code }}</bdi>
                  }
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.columns.netAmount' | translate }}</dt>
                <dd>
                  <bdi dir="ltr" class="app-money">{{ settlement.net_amount }}</bdi>
                  @if (currencyCode(); as code) {
                    <bdi dir="ltr" class="app-money__currency">{{ code }}</bdi>
                  }
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.columns.carryForwardAmount' | translate }}</dt>
                <dd>
                  <bdi dir="ltr" class="app-money">{{ settlement.carry_forward_amount }}</bdi>
                  @if (currencyCode(); as code) {
                    <bdi dir="ltr" class="app-money__currency">{{ code }}</bdi>
                  }
                </dd>
              </div>
              <div>
                <dt>{{ 'settlements.fields.calculationHash' | translate }}</dt>
                <dd class="settlement-details__hash">
                  <bdi dir="ltr">{{ settlement.calculation_hash || empty }}</bdi>
                </dd>
              </div>
            </ng-container>
          </app-info-card>

          <app-info-card
            class="settlement-details__span"
            [title]="'settlements.details.timeline' | translate"
            [rows]="timelineRows()"
          />

          @if (noteRows().length > 0) {
            <app-info-card
              class="settlement-details__span"
              [title]="'settlements.details.notes' | translate"
              [rows]="noteRows()"
            />
          }
        </div>

        <app-settlement-statement
          [settlementId]="settlement.id"
          [currencyCode]="settlement.currency_code ?? null"
          (detailLoaded)="currentSettlement.set($event)"
        />
      </div>

      <mat-dialog-actions align="end">
        @if (statementExport(); as source) {
          <app-export-button [api]="source" filenamePrefix="settlement-ledger" />
        }
        <button
          mat-flat-button
          class="gray action-button action-button--secondary"
          type="button"
          (click)="close()"
        >
          {{ 'actions.close' | translate }}
        </button>
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
  styles: `
    .settlement-details__cards {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
    }

    /* Timeline and notes read better as full-width rows under the two
       summary columns. */
    .settlement-details__span {
      grid-column: 1 / -1;
    }

    .settlement-details__hash {
      font-family: var(--appFontMono);
      font-size: var(--cj-text-xs);
    }
  `,
})
export class SettlementDetailsDialogComponent {
  readonly data = inject<SettlementDetailsDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<SettlementDetailsDialogComponent, void>);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly tenantLookup = inject(TenantLookup);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly vendorLookup = inject(VendorLookup);

  private readonly settlementsApi = inject(SettlementsApiService);
  readonly currentSettlement = signal(this.data.settlement);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly statementExport = computed(() => {
    const row = this.settlement;
    return row.closed_at && this.permissions.has(this.session.admin()?.role, 'settlements.show-all')
      ? this.settlementsApi.statementExportSource(row)
      : null;
  });

  get settlement(): Settlement {
    return this.currentSettlement();
  }
  readonly empty = this.i18n.instant('settlements.emptyValue');

  readonly statusLabels = computed(() => settlementStatusLabels(this.i18n));
  readonly statusText = computed(() => settlementStatusText(this.settlement, this.i18n));
  readonly settlementNumber = computed(
    () => this.settlement.settlement_number?.trim() || `#${this.settlement.id}`,
  );
  readonly periodText = computed(() =>
    settlementPeriodText(
      this.settlement,
      (value) => formatBackendUtcDateTime(value, this.locale, 'mediumDate', this.empty),
      this.empty,
    ),
  );

  /** Plain names for the shared link treatment — `null` renders the muted `#id`. */
  readonly tenantName = computed(
    () => this.tenantLookup.nameFor(this.settlement.tenant_id) ?? null,
  );
  readonly vendorName = computed(
    () =>
      this.settlement.vendor_name ?? this.vendorLookup.nameFor(this.settlement.vendor_id) ?? null,
  );
  /** Currency CODE for the link + money suffixes — payload first, lookup fallback. */
  readonly currencyCode = computed(
    () =>
      this.settlement.currency_code?.trim() ||
      this.currencyLookup.nameFor(this.settlement.currency_id) ||
      null,
  );

  readonly timelineRows = computed(() =>
    (
      [
        ['settlements.fields.closedAt', this.settlement.closed_at],
        ['settlements.fields.approvedAt', this.settlement.approved_at],
        ['settlements.fields.disputedAt', this.settlement.disputed_at],
        ['settlements.fields.paidAt', this.settlement.paid_at],
        ['settlements.fields.createdAt', this.settlement.created_at],
        ['settlements.fields.updatedAt', this.settlement.updated_at],
      ] as const
    ).map(([key, value]) => ({
      label: this.i18n.instant(key),
      value: formatBackendUtcDateTime(value, this.locale, 'medium', this.empty),
    })),
  );

  /** Free-text lifecycle notes; only rendered when the backend actually set one. */
  readonly noteRows = computed(() =>
    (
      [
        ['settlements.fields.approvalNote', this.settlement.approval_note],
        ['settlements.fields.disputeReason', this.settlement.dispute_reason],
        ['settlements.fields.failureReason', this.settlement.failure_reason],
      ] as const
    )
      .filter(([, value]) => Boolean(value?.trim()))
      .map(([key, value]) => ({ label: this.i18n.instant(key), value: value as string })),
  );

  /**
   * `null` whenever the generated enum does not know the value, which is the
   * branch that falls back to the server's `status_label`. Resolved here rather
   * than with an inline template guard so the chip's `[value]` stays typed.
   */
  readonly chipStatus = computed<SettlementStatus | null>(() =>
    settlementStatusIsKnown(this.settlement.status) ? this.settlement.status : null,
  );

  statusVariant = settlementStatusVariant;

  close(): void {
    this.dialogRef.close();
  }
}
