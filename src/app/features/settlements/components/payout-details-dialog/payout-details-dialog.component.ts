import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { RouterLink } from '@angular/router';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Paginated } from '@core/models/paginated.model';
import {
  PaginatorComponent,
  PaginatorPageEvent,
} from '@shared/components/paginator/paginator.component';
import { PayoutHistoryEvent, PayoutsApiService } from '../../services/payouts-api.service';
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
 * The immutable destination snapshot is already masked by the server. Render
 * every recorded field without requesting or reconstructing account details.
 */
@Component({
  selector: 'app-payout-details-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogShellComponent,
    PaginatorComponent,
    RelativeDateComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
    StatusChipComponent,
  ],
  template: `
    <app-dialog-shell
      class="app-dialog payout-details"
      [title]="'payouts.details.title' | translate: { number: payoutNumber() }"
      closeLabel="actions.dismiss"
      (closeRequested)="close()"
      size="lg"
      icon=""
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

              @if (payout.hold_origin && payout.status === heldStatus) {
                <div>
                  <dt>{{ 'payouts.fields.holdOrigin' | translate }}</dt>
                  <dd>{{ 'payouts.hold.origins.' + payout.hold_origin | translate }}</dd>
                </div>
              }
              @if (payout.evidence_outcome) {
                <div>
                  <dt>{{ 'payouts.fields.evidenceOutcome' | translate }}</dt>
                  <dd>{{ 'payouts.evidence.' + payout.evidence_outcome | translate }}</dd>
                </div>
              }

              <div>
                <dt>{{ 'payouts.columns.amount' | translate }}</dt>
                <!-- DECIMAL string, printed verbatim. -->
                <dd>
                  <bdi dir="ltr" class="app-money">{{ payout.amount }}</bdi>
                  @if (currencyCode(); as code) {
                    <bdi dir="ltr" class="app-money__currency">{{ code }}</bdi>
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
                    @if (payout.settlement_number && canViewSettlement()) {
                      <a
                        class="app-reference-ellipsis payout-details__settlement"
                        routerLink="/settlements"
                        [queryParams]="{ settlementNumber: payout.settlement_number }"
                        [title]="payout.settlement_number"
                        (click)="close()"
                        ><bdi>{{ payout.settlement_number }}</bdi></a
                      >
                    } @else {
                      <app-entity-label
                        [name]="payout.settlement_number ?? null"
                        [id]="payout.settlement_id"
                        [reference]="true"
                      />
                    }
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
            ><ol class="payout-timeline">
              @for (event of timelineRows(); track event.key) {
                <li>
                  <span>{{ event.label }}</span
                  ><app-relative-date [value]="event.date" />
                  @if (event.reason) {
                    <p>{{ event.reason }}</p>
                  }
                </li>
              }
            </ol>
            @if (historyPage(); as events) {
              @if (events.pagination.total > events.pagination.per_page) {
                <app-paginator
                  class="payout-history-paginator"
                  [data]="events"
                  (pageChange)="loadHistory($event)"
                />
              }
            }
            @if (historyUnavailable()) {
              <button mat-button type="button" (click)="loadHistory()">
                {{ 'actions.retry' | translate }}
              </button>
            }
          </app-info-card>

          @if (payout.note || noteRows().length > 0) {
            <app-info-card
              class="payout-details__span"
              [title]="'payouts.details.notes' | translate"
              [rows]="noteRows()"
            >
              @if (payout.note) {
                <p class="payout-details__note">{{ payout.note }}</p>
              }
            </app-info-card>
          }
        </div>

        <app-info-card
          class="payout-details__snapshot"
          data-testid="payout-destination"
          [title]="'payouts.details.destination' | translate"
        >
          <ng-container infoCardRow>
            @for (row of destinationRows(); track row.key) {
              <div [attr.data-destination-field]="row.key">
                <dt>{{ row.label }}</dt>
                <dd>
                  @if (row.key === 'is_verified') {
                    <app-status-chip
                      [value]="row.verified ? 'yes' : 'no'"
                      [labelMap]="verificationLabels()"
                      [variant]="row.verified ? 'success' : 'muted'"
                    />
                  } @else {
                    <bdi
                      [attr.dir]="row.key === 'reference' ? 'ltr' : 'auto'"
                      [class.payout-details__reference]="row.key === 'reference'"
                      >{{ row.value }}</bdi
                    >
                  }
                </dd>
              </div>
            }
          </ng-container>
          @if (destinationRows().length === 0) {
            <p class="mb-0">{{ 'payouts.destination.empty' | translate }}</p>
          }
          <p class="payout-details__hint mb-0" data-testid="payout-destination-masked">
            <i class="ri-lock-line" aria-hidden="true"></i>
            {{ 'payouts.details.destinationMasked' | translate }}
          </p>
        </app-info-card>
      </div>

      <mat-dialog-actions align="end">
        @if (payout.settlement_id) {
          <button
            mat-flat-button
            class="tagus action-button action-button--primary"
            type="button"
            data-testid="payout-filter-settlement"
            (click)="filterBySettlement()"
          >
            {{ 'payouts.details.filterBySettlement' | translate }}
          </button>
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
    @use '../../../../../styles/cartjoin-tokens' as cj;
    .payout-timeline {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 16px;
    }
    .payout-timeline li {
      display: grid;
      grid-template-columns: 140px minmax(0, 1fr);
      gap: 4px 16px;
    }
    .payout-timeline li > span {
      color: var(--appMutedTextColor);
    }
    .payout-timeline p {
      grid-column: 2;
      margin: 0;
      overflow-wrap: break-word;
    }
    .payout-history-paginator {
      display: block;
      margin-block-start: var(--appSpace4);
      padding-block-start: var(--appSpace3);
      border-block-start: 1px solid var(--appBorderColor);
    }
    .payout-details__note {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: break-word;
    }
    .payout-details__settlement {
      color: var(--appHeadingColor);
      text-decoration: none;
    }
    .payout-details__settlement:hover {
      text-decoration: underline;
    }
    @include cj.cj-down(md) {
      .payout-timeline li {
        grid-template-columns: 1fr;
      }
      .payout-timeline p {
        grid-column: 1;
      }
    }
    .payout-details__cards {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
    }

    /* Timeline, notes and the destination snapshot read better as
       full-width rows under the two summary columns. */
    .payout-details__span {
      grid-column: 1 / -1;
    }

    .payout-details__snapshot {
      display: block;
      margin-block-start: 16px;
    }

    .payout-details__reference {
      font-family: var(--appFontMono);
    }

    .payout-details__hint {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-block-start: 12px;
      font-size: var(--cj-text-xs);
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

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly canViewSettlement = computed(() =>
    this.permissions.has(this.session.admin()?.role, SETTLEMENT_PERMISSIONS.showAll),
  );
  readonly payout = this.data.payout;
  readonly empty = this.i18n.instant('payouts.emptyValue');

  protected readonly heldStatus = PayoutStatus.HELD;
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

  readonly destinationRows = computed(() => {
    this.i18n.language();
    this.i18n.catalogueVersion();
    const labels: Readonly<Record<string, string>> = {
      provider: 'payouts.destination.provider',
      holder: 'payouts.destination.holder',
      reference: 'payouts.destination.reference',
      is_verified: 'payouts.destination.verified',
    };
    return Object.entries(this.payout.destination_snapshot ?? {}).map(([key, value]) => ({
      key,
      label: Object.hasOwn(labels, key) ? this.i18n.instant(labels[key]!) : humanize(key),
      value:
        key === 'provider' && typeof value === 'string' ? humanize(value) : snapshotText(value),
      verified: value === true || value === 1 || value === '1' || value === 'true',
    }));
  });

  readonly verificationLabels = computed(() => {
    this.i18n.language();
    this.i18n.catalogueVersion();
    return {
      yes: this.i18n.instant('payouts.destination.yes'),
      no: this.i18n.instant('payouts.destination.no'),
    };
  });

  private readonly historyApi = inject(PayoutsApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly historyPage = signal<Paginated<PayoutHistoryEvent> | null>(null);
  readonly historyUnavailable = signal(false);

  constructor() {
    this.loadHistory();
  }

  loadHistory({ page, per_page }: PaginatorPageEvent = { page: 1, per_page: 15 }): void {
    this.historyUnavailable.set(false);
    this.historyApi
      .history(this.payout.id, page, per_page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (events) => this.historyPage.set(events ?? null),
        error: () => this.historyUnavailable.set(true),
      });
  }

  private readonly legacyTimelineRows = computed(() =>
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
    )
      .filter(([, value]) => !!value)
      .map(([key, value]) => ({
        key,
        label: this.i18n.instant(key),
        date: value!,
        value: formatBackendUtcDateTime(value, this.locale, 'medium', this.empty),
        reason:
          key === 'payouts.fields.heldAt'
            ? this.payout.hold_reason
            : key === 'payouts.fields.failedAt'
              ? [this.payout.failure_code, this.payout.failure_reason].filter(Boolean).join(' / ')
              : null,
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
  );

  readonly timelineRows = computed(() => {
    const history = this.historyPage();
    if (!history) return this.legacyTimelineRows();

    return history.items.map((entry) => ({
      key: String(entry.id),
      label: entry.event_type_label,
      date: entry.occurred_at,
      reason: entry.reason,
    }));
  });

  readonly noteRows = computed(() =>
    (
      [
        ['payouts.fields.holdReason', this.payout.held_at ? null : this.payout.hold_reason],
        ['payouts.fields.failureCode', this.payout.failed_at ? null : this.payout.failure_code],
        ['payouts.fields.failureReason', this.payout.failed_at ? null : this.payout.failure_reason],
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

// Only labels/provider names are humanized; masked account values stay verbatim.
function humanize(value: string): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function snapshotText(value: unknown): string {
  return typeof value === 'string' ? value : (JSON.stringify(value) ?? String(value));
}
