import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement } from '@domain/models/settlement.model';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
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

/**
 * The settlement "detail" view.
 *
 * **There is no `GET /settlements/{id}`**, so this panel is rendered entirely
 * from the row the list already loaded — it performs no request, and there is
 * no `:id` route that could be deep-linked into and then fail to refetch
 * (settlements.md: "the list row is all the data there is").
 *
 * It is also where the missing line items are declared: the controller
 * eager-loads `['lines']` but `SettlementResource` does not serialize them, so
 * the panel says the breakdown is unavailable rather than deriving a fake one
 * from gross − commission.
 */
@Component({
  selector: 'app-settlement-details-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  template: `
    <div class="create-dialog-box app-dialog settlement-details">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">
          {{ 'settlements.details.title' | translate: { number: settlementNumber() } }}
        </h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [attr.aria-label]="'actions.dismiss' | translate"
          (click)="close()"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <div mat-dialog-content>
        <!--
          Facts render as stacked label-over-value rows in a responsive
          two-column grid: every value keeps one readable line (no letter
          stacks), the status chip gets a full row, and timestamps share a
          dedicated cluster at the end.
        -->
        <div class="settlement-details__grid">
          <div class="settlement-details__fact settlement-details__fact--status">
            <dt class="fw-semibold">{{ 'settlements.columns.status' | translate }}</dt>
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

          <div class="settlement-details__fact">
            <dt class="fw-semibold">{{ 'settlements.columns.tenant' | translate }}</dt>
            <dd>
              <app-entity-link type="tenant" [id]="settlement.tenant_id">
                <bdi dir="auto">{{ tenantName() }}</bdi>
              </app-entity-link>
            </dd>
          </div>

          <div class="settlement-details__fact">
            <dt class="fw-semibold">{{ 'settlements.columns.vendor' | translate }}</dt>
            <dd>
              <app-entity-link type="vendor" [id]="settlement.vendor_id">
                <bdi dir="auto">{{ vendorName() }}</bdi>
              </app-entity-link>
            </dd>
          </div>

          <div class="settlement-details__fact">
            <dt class="fw-semibold">{{ 'settlements.columns.currency' | translate }}</dt>
            <dd>
              <app-entity-link type="currency" [id]="settlement.currency_id">
                <bdi dir="auto">{{ currencyName() }}</bdi>
              </app-entity-link>
            </dd>
          </div>

          <div class="settlement-details__fact">
            <dt class="fw-semibold">{{ 'settlements.columns.period' | translate }}</dt>
            <dd>
              <bdi dir="ltr">{{ periodText() }}</bdi>
            </dd>
          </div>
        </div>

        <div class="settlement-details__figures">
          <!-- DECIMAL strings, printed exactly as the API sent them. -->
          <div class="settlement-details__fact">
            <dt class="fw-semibold">{{ 'settlements.columns.grossAmount' | translate }}</dt>
            <dd>
              <bdi dir="ltr" class="settlement-details__figure">{{ settlement.gross_amount }}</bdi>
            </dd>
          </div>
          <div class="settlement-details__fact">
            <dt class="fw-semibold">{{ 'settlements.columns.commissionAmount' | translate }}</dt>
            <dd>
              <bdi dir="ltr" class="settlement-details__figure">
                {{ settlement.commission_amount }}
              </bdi>
            </dd>
          </div>
          <div class="settlement-details__fact">
            <dt class="fw-semibold">{{ 'settlements.columns.netAmount' | translate }}</dt>
            <dd>
              <bdi dir="ltr" class="settlement-details__figure">{{ settlement.net_amount }}</bdi>
            </dd>
          </div>
          <div class="settlement-details__fact">
            <dt class="fw-semibold">
              {{ 'settlements.columns.carryForwardAmount' | translate }}
            </dt>
            <dd>
              <bdi dir="ltr" class="settlement-details__figure">
                {{ settlement.carry_forward_amount }}
              </bdi>
            </dd>
          </div>

          <div class="settlement-details__fact settlement-details__fact--full">
            <dt class="fw-semibold">{{ 'settlements.fields.calculationHash' | translate }}</dt>
            <dd class="settlement-details__hash">
              <bdi dir="ltr">{{ settlement.calculation_hash || empty }}</bdi>
            </dd>
          </div>
        </div>

        <h6 class="settlement-details__subtitle">
          {{ 'settlements.details.timeline' | translate }}
        </h6>
        <div class="settlement-details__grid">
          @for (entry of timestamps(); track entry.key) {
            <div class="settlement-details__fact">
              <dt class="fw-semibold">{{ entry.key | translate }}</dt>
              <dd>
                <bdi dir="ltr">{{ entry.value }}</bdi>
              </dd>
            </div>
          }
        </div>

        @if (notes().length > 0) {
          <h6 class="settlement-details__subtitle">
            {{ 'settlements.details.notes' | translate }}
          </h6>
          <div class="settlement-details__grid settlement-details__notes">
            @for (note of notes(); track note.key) {
              <div class="settlement-details__fact">
                <dt class="fw-semibold">{{ note.key | translate }}</dt>
                <dd>
                  <bdi dir="auto">{{ note.value }}</bdi>
                </dd>
              </div>
            }
          </div>
        }

        <!--
          The controller eager-loads the lines relation, but the resource never
          serializes it. Saying so is the honest rendering; a synthesised
          breakdown would look like data.

          (No backticks in this comment: the whole template is a backtick
          template literal, and one here would terminate it mid-markup.)
        -->
        <p class="settlement-details__hint mb-0" data-testid="settlement-lines-unavailable">
          <i class="ri-information-line" aria-hidden="true"></i>
          {{ 'settlements.details.linesUnavailable' | translate }}
        </p>
      </div>

      <mat-dialog-actions align="end">
        <button mat-flat-button class="gray" type="button" (click)="close()">
          {{ 'actions.close' | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .settlement-details__grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px 24px;
      margin-bottom: 0;
    }

    /* Stacked label-over-value rows: values keep one readable line instead of
       wrapping inside narrow auto-fit columns. */
    .settlement-details__fact {
      min-width: 0;
      padding-block: 6px;
      border-bottom: 1px dashed var(--appBorderColor);

      dt {
        margin-block-end: 3px;
        color: var(--paragraphColor);
        font-size: 12px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      dd {
        margin-bottom: 0;
        color: var(--appHeadingColor);
        overflow-wrap: anywhere;
      }

      @media (max-width: 575px) {
        grid-column: 1 / -1;
      }
    }

    .settlement-details__fact--status dd {
      padding-block-start: 2px;
    }

    .settlement-details__figures {
      margin-block-start: 14px;
      padding-block-start: 14px;
      border-top: 1px solid var(--appBorderColor);
    }

    .settlement-details__subtitle {
      margin: 18px 0 10px;
      color: var(--paragraphColor);
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .settlement-details__figure {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }

    .settlement-details__hash {
      font-family: var(--fontFamilyMono, monospace);
      font-size: 12px;
    }

    .settlement-details__notes {
      margin-block-start: 0;
    }

    .settlement-details__hint {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-block-start: 20px;
      padding: 12px 14px;
      border-radius: 8px;
      color: var(--paragraphColor);
      background: color-mix(in srgb, var(--heraBlueColor) 8%, transparent);
    }

    @media (max-width: 575px) {
      .settlement-details__grid {
        grid-template-columns: 1fr;
      }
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

  readonly settlement = this.data.settlement;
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
  readonly tenantName = computed(
    () => this.tenantLookup.nameFor(this.settlement.tenant_id) ?? `#${this.settlement.tenant_id}`,
  );
  readonly vendorName = computed(
    () =>
      this.vendorLookup.nameWithIdFor(this.settlement.vendor_id) ?? `#${this.settlement.vendor_id}`,
  );
  readonly currencyName = computed(
    () =>
      this.currencyLookup.nameWithIdFor(this.settlement.currency_id) ??
      `#${this.settlement.currency_id}`,
  );

  readonly timestamps = computed(() =>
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
      key,
      value: formatBackendUtcDateTime(value, this.locale, 'medium', this.empty),
    })),
  );

  /** Free-text lifecycle notes; only rendered when the backend actually set one. */
  readonly notes = computed(() =>
    (
      [
        ['settlements.fields.approvalNote', this.settlement.approval_note],
        ['settlements.fields.disputeReason', this.settlement.dispute_reason],
        ['settlements.fields.failureReason', this.settlement.failure_reason],
      ] as const
    )
      .filter(([, value]) => Boolean(value?.trim()))
      .map(([key, value]) => ({ key, value: value as string })),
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
