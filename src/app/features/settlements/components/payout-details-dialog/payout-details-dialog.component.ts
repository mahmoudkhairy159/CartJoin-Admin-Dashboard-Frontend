import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout } from '@domain/models/payout.model';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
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
 * The body composes the shared detail skeleton — `app-info-card` sections
 * (summary, transfer, timeline, notes) with projected semantic rows for the
 * chip, the entity links and the money string — instead of a hand-rolled fact
 * grid. Entity references render through the shared name+ID treatment: the
 * payload's `vendor_name` and `settlement_number` lead, the session lookups
 * cover a stale payload, and a missing name degrades to the muted `#id`. The
 * settlement stays **text** (no `settlement` entity destination exists — no
 * admin show route), and the payout account has no name anywhere on this
 * surface, so it renders as the documented muted `#id` fallback.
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
    DialogShellComponent,
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  template: `
    <app-dialog-shell
      class="app-dialog payout-details"
      [title]="'payouts.details.title' | translate: { number: payoutNumber() }"
      closeLabel="actions.dismiss"
      (closeRequested)="close()"
      size="lg"
      icon="ri-bank-card-line"
    >
      <div mat-dialog-content>
        <div class="payout-details__cards">
          <app-info-card [title]="'payouts.details.summary' | translate">
            <ng-container infoCardRow>
              <div>
                <dt>{{ 'payouts.columns.status' | translate }}</dt>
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
                <dt>{{ 'payouts.columns.amount' | translate }}</dt>
                <!-- DECIMAL string, printed verbatim. -->
                <dd>
                  <bdi dir="ltr" class="app-money">{{ payout.amount }}</bdi>
                  @if (currencyCode(); as code) {
                    <bdi dir="ltr" class="app-money-suffix">{{ code }}</bdi>
                  }
                </dd>
              </div>

              <div>
                <dt>{{ 'payouts.columns.tenant' | translate }}</dt>
                <dd>
                  <app-entity-link
                    type="tenant"
                    [id]="payout.tenant_id"
                    [name]="tenantName() ?? null"
                  />
                </dd>
              </div>

              <div>
                <dt>{{ 'payouts.columns.vendor' | translate }}</dt>
                <dd>
                  <app-entity-link
                    type="vendor"
                    [id]="payout.vendor_id"
                    [name]="vendorName() ?? null"
                  />
                </dd>
              </div>

              <div>
                <dt>{{ 'payouts.columns.currency' | translate }}</dt>
                <dd>
                  <app-entity-link
                    type="currency"
                    [id]="payout.currency_id"
                    [name]="currencyCode() ?? null"
                  />
                </dd>
              </div>

              <!--
                Plain text on purpose: no admin settlement show route exists, so
                there is no settlement entity destination to link to. The
                readable settlement_number leads, the muted id trails.
              -->
              <div>
                <dt>{{ 'payouts.columns.settlement' | translate }}</dt>
                <dd>
                  @if (payout.settlement_id) {
                    <app-entity-label
                      [name]="payout.settlement_number ?? null"
                      [id]="payout.settlement_id"
                    />
                  } @else {
                    <bdi dir="auto">{{ empty }}</bdi>
                  }
                </dd>
              </div>
            </ng-container>
          </app-info-card>

          <app-info-card [title]="'payouts.details.transfer' | translate">
            <ng-container infoCardRow>
              <div>
                <dt>{{ 'payouts.columns.provider' | translate }}</dt>
                <dd>
                  <bdi dir="auto">{{ payout.provider || empty }}</bdi>
                </dd>
              </div>

              <div>
                <dt>{{ 'payouts.columns.transferReference' | translate }}</dt>
                <dd>
                  <bdi dir="ltr">{{ payout.transfer_reference || empty }}</bdi>
                </dd>
              </div>

              <div>
                <dt>{{ 'payouts.fields.proofReference' | translate }}</dt>
                <dd>
                  <bdi dir="ltr">{{ payout.proof_reference || empty }}</bdi>
                </dd>
              </div>

              <div>
                <dt>{{ 'payouts.fields.payoutAccount' | translate }}</dt>
                <!--
                  No name exists for a payout account anywhere on this surface;
                  the muted id is the documented fallback, the dash the
                  absent case.
                -->
                <dd>
                  @if (payout.vendor_payout_account_id) {
                    <app-entity-label [id]="payout.vendor_payout_account_id" />
                  } @else {
                    <bdi dir="auto">{{ empty }}</bdi>
                  }
                </dd>
              </div>
            </ng-container>
          </app-info-card>

          <app-info-card
            class="payout-details__span"
            [title]="'payouts.details.timeline' | translate"
            [rows]="timelineRows()"
          />

          @if (noteRows().length > 0) {
            <app-info-card
              class="payout-details__span"
              [title]="'payouts.details.notes' | translate"
              [rows]="noteRows()"
            />
          }
        </div>

        <div class="payout-details__snapshot payout-details__span">
          <!-- The viewer renders its own titled card; the mask notice sits beneath. -->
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
    </app-dialog-shell>
  `,
  styles: `
    .payout-details__cards {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
    }

    /* Timeline, notes and the destination snapshot read better as
       full-width rows under the two summary columns. */
    .payout-details__span {
      grid-column: 1 / -1;
    }

    .payout-details__snapshot {
      margin-block-start: 20px;
    }

    .payout-details__hint {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-block-start: 12px;
      font-size: 12px;
      color: var(--paragraphColor);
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
  private readonly vendorLookup = inject(VendorLookup);

  readonly payout = this.data.payout;
  readonly empty = this.i18n.instant('payouts.emptyValue');

  readonly statusLabels = computed(() => payoutStatusLabels(this.i18n));
  readonly statusText = computed(() => payoutStatusText(this.payout, this.i18n));
  readonly chipStatus = computed<PayoutStatus | null>(() =>
    payoutStatusIsKnown(this.payout.status) ? this.payout.status : null,
  );
  readonly payoutNumber = computed(() => this.payout.payout_number?.trim() || `#${this.payout.id}`);

  /** Plain names for the shared link treatment — `null` renders the muted `#id`. */
  readonly tenantName = computed(() => this.tenantLookup.nameFor(this.payout.tenant_id) ?? null);
  readonly vendorName = computed(
    () => this.payout.vendor_name ?? this.vendorLookup.nameFor(this.payout.vendor_id) ?? null,
  );
  /** Currency CODE for the link + money suffix — payload first, lookup fallback. */
  readonly currencyCode = computed(
    () =>
      this.payout.currency_code?.trim() ||
      this.currencyLookup.nameFor(this.payout.currency_id) ||
      null,
  );

  /** The three keys the backend documents; anything else humanizes itself. */
  readonly snapshotLabels = computed<Readonly<Record<string, string>>>(() => ({
    provider: this.i18n.instant('payouts.destination.provider'),
    holder: this.i18n.instant('payouts.destination.holder'),
    reference: this.i18n.instant('payouts.destination.reference'),
  }));

  readonly timelineRows = computed(() =>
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
      label: this.i18n.instant(key),
      value: formatBackendUtcDateTime(value, this.locale, 'medium', this.empty),
    })),
  );

  readonly noteRows = computed(() =>
    (
      [
        ['payouts.fields.holdReason', this.payout.hold_reason],
        ['payouts.fields.failureCode', this.payout.failure_code],
        ['payouts.fields.failureReason', this.payout.failure_reason],
        ['payouts.fields.note', this.payout.note],
      ] as const
    )
      .filter(([, value]) => Boolean(value?.trim()))
      .map(([key, value]) => ({ label: this.i18n.instant(key), value: value as string })),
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
