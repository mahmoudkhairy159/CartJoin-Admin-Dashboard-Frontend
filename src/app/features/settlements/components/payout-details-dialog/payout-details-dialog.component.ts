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
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout } from '@domain/models/payout.model';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  payoutStatusIsKnown,
  payoutStatusLabels,
  payoutStatusText,
  payoutStatusVariant,
} from '../../settlement-display.util';

export interface PayoutDetailsDialogData {
  payout: Payout;
}

/** Closing with this asks the list to scope itself to the payout's settlement. */
export type PayoutDetailsDialogResult = { kind: 'filter-settlement'; settlementId: number };

/**
 * The payout "detail" view — rendered from the already-loaded list row.
 * `GET /payouts/{payout}` does not exist, so nothing here refetches and no
 * `:id` route is registered.
 *
 * `destination_snapshot` is displayed through `app-json-viewer` exactly as the
 * API sent it. It is **already masked server-side** (`holder: '****'`, masked
 * reference) and the key set is free-form, so a schema-free viewer is both the
 * safe and the honest rendering: the dashboard never asks for, derives or
 * stores unmasked account data (settlements.md Constraint 4).
 */
@Component({
  selector: 'app-payout-details-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    EntityLinkComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  template: `
    <div class="create-dialog-box app-dialog payout-details">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">{{ 'payouts.details.title' | translate: { number: payoutNumber() } }}</h4>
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
        <dl class="tagus-dl payout-details__grid">
          <div>
            <dt class="fw-semibold">{{ 'payouts.columns.status' | translate }}</dt>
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
            <dt class="fw-semibold">{{ 'payouts.columns.amount' | translate }}</dt>
            <!-- DECIMAL string, printed verbatim. -->
            <dd>
              <bdi dir="ltr">{{ payout.amount }}</bdi>
            </dd>
          </div>

          <div>
            <dt class="fw-semibold">{{ 'payouts.columns.tenant' | translate }}</dt>
            <dd>
              <app-entity-link type="tenant" [id]="payout.tenant_id">
                <bdi dir="auto">{{ tenantName() }}</bdi>
              </app-entity-link>
            </dd>
          </div>

          <div>
            <dt class="fw-semibold">{{ 'payouts.columns.vendor' | translate }}</dt>
            <dd>
              <app-entity-link type="vendor" [id]="payout.vendor_id">
                <bdi dir="ltr">#{{ payout.vendor_id }}</bdi>
              </app-entity-link>
            </dd>
          </div>

          <div>
            <dt class="fw-semibold">{{ 'payouts.columns.currency' | translate }}</dt>
            <dd>
              <app-entity-link type="currency" [id]="payout.currency_id">
                <bdi dir="auto">{{ currencyName() }}</bdi>
              </app-entity-link>
            </dd>
          </div>

          <!-- No admin settlement show route exists, so this stays plain text. -->
          <div>
            <dt class="fw-semibold">{{ 'payouts.columns.settlement' | translate }}</dt>
            <dd>
              <bdi dir="ltr">{{ payout.settlement_id ? '#' + payout.settlement_id : empty }}</bdi>
            </dd>
          </div>

          <div>
            <dt class="fw-semibold">{{ 'payouts.columns.provider' | translate }}</dt>
            <dd>
              <bdi dir="auto">{{ payout.provider || empty }}</bdi>
            </dd>
          </div>

          <div>
            <dt class="fw-semibold">{{ 'payouts.columns.transferReference' | translate }}</dt>
            <dd>
              <bdi dir="ltr">{{ payout.transfer_reference || empty }}</bdi>
            </dd>
          </div>

          <div>
            <dt class="fw-semibold">{{ 'payouts.fields.proofReference' | translate }}</dt>
            <dd>
              <bdi dir="ltr">{{ payout.proof_reference || empty }}</bdi>
            </dd>
          </div>

          <div>
            <dt class="fw-semibold">{{ 'payouts.fields.payoutAccount' | translate }}</dt>
            <dd>
              <bdi dir="ltr">{{
                payout.vendor_payout_account_id ? '#' + payout.vendor_payout_account_id : empty
              }}</bdi>
            </dd>
          </div>

          @for (entry of timestamps(); track entry.key) {
            <div>
              <dt class="fw-semibold">{{ entry.key | translate }}</dt>
              <dd>
                <bdi dir="ltr">{{ entry.value }}</bdi>
              </dd>
            </div>
          }
        </dl>

        @if (notes().length > 0) {
          <dl class="tagus-dl payout-details__notes">
            @for (note of notes(); track note.key) {
              <div>
                <dt class="fw-semibold">{{ note.key | translate }}</dt>
                <dd>
                  <bdi dir="auto">{{ note.value }}</bdi>
                </dd>
              </div>
            }
          </dl>
        }

        <div class="payout-details__snapshot">
          <app-json-viewer
            [title]="'payouts.details.destination' | translate"
            [data]="payout.destination_snapshot"
            [labels]="snapshotLabels()"
          />
          <p class="payout-details__hint mb-0" data-testid="payout-destination-masked">
            <i class="ri-shield-check-line" aria-hidden="true"></i>
            {{ 'payouts.details.destinationMasked' | translate }}
          </p>
        </div>
      </div>

      <mat-dialog-actions align="end">
        @if (payout.settlement_id) {
          <button
            mat-flat-button
            class="gray"
            type="button"
            data-testid="payout-filter-settlement"
            (click)="filterBySettlement()"
          >
            {{ 'payouts.details.filterBySettlement' | translate }}
          </button>
        }
        <button mat-flat-button class="tagus" type="button" (click)="close()">
          {{ 'actions.close' | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .payout-details__grid,
    .payout-details__notes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
      margin-bottom: 0;
    }

    .payout-details__notes {
      margin-block-start: 20px;
    }

    .payout-details dd {
      margin-bottom: 0;
      color: var(--paragraphColor);
      overflow-wrap: anywhere;
    }

    .payout-details__snapshot {
      margin-block-start: 20px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--borderColor, rgba(0, 0, 0, 0.08));
    }

    .payout-details__hint {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-block-start: 12px;
      font-size: 12px;
      color: var(--paragraphColor);
    }

    @media (max-width: 575px) {
      .payout-details__grid,
      .payout-details__notes {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PayoutDetailsDialogComponent {
  readonly data = inject<PayoutDetailsDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<PayoutDetailsDialogComponent, PayoutDetailsDialogResult | undefined>>(
      MatDialogRef,
    );
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly tenantLookup = inject(TenantLookup);
  private readonly currencyLookup = inject(CurrencyLookup);

  readonly payout = this.data.payout;
  readonly empty = this.i18n.instant('payouts.emptyValue');

  readonly statusLabels = computed(() => payoutStatusLabels(this.i18n));
  readonly statusText = computed(() => payoutStatusText(this.payout, this.i18n));
  readonly chipStatus = computed<PayoutStatus | null>(() =>
    payoutStatusIsKnown(this.payout.status) ? this.payout.status : null,
  );
  readonly payoutNumber = computed(() => this.payout.payout_number?.trim() || `#${this.payout.id}`);
  readonly tenantName = computed(
    () => this.tenantLookup.nameFor(this.payout.tenant_id) ?? `#${this.payout.tenant_id}`,
  );
  readonly currencyName = computed(
    () => this.currencyLookup.nameFor(this.payout.currency_id) ?? `#${this.payout.currency_id}`,
  );

  /** The three keys the backend documents; anything else humanizes itself. */
  readonly snapshotLabels = computed<Readonly<Record<string, string>>>(() => ({
    provider: this.i18n.instant('payouts.destination.provider'),
    holder: this.i18n.instant('payouts.destination.holder'),
    reference: this.i18n.instant('payouts.destination.reference'),
  }));

  readonly timestamps = computed(() =>
    (
      [
        ['payouts.fields.processingAt', this.payout.processing_at],
        ['payouts.fields.transferredAt', this.payout.transferred_at],
        ['payouts.fields.paidAt', this.payout.paid_at],
        ['payouts.fields.heldAt', this.payout.held_at],
        ['payouts.fields.failedAt', this.payout.failed_at],
        ['payouts.fields.cancelledAt', this.payout.cancelled_at],
        ['payouts.fields.createdAt', this.payout.created_at],
      ] as const
    ).map(([key, value]) => ({
      key,
      value: formatBackendUtcDateTime(value, this.locale, 'medium', this.empty),
    })),
  );

  readonly notes = computed(() =>
    (
      [
        ['payouts.fields.holdReason', this.payout.hold_reason],
        ['payouts.fields.failureCode', this.payout.failure_code],
        ['payouts.fields.failureReason', this.payout.failure_reason],
        ['payouts.fields.note', this.payout.note],
      ] as const
    )
      .filter(([, value]) => Boolean(value?.trim()))
      .map(([key, value]) => ({ key, value: value as string })),
  );

  statusVariant = payoutStatusVariant;

  filterBySettlement(): void {
    const settlementId = this.payout.settlement_id;
    if (settlementId) {
      this.dialogRef.close({ kind: 'filter-settlement', settlementId });
    }
  }

  close(): void {
    this.dialogRef.close();
  }
}
