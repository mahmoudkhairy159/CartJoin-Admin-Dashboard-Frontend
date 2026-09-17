import { I18nService } from '@core/i18n/i18n.service';
import { PayoutStatus, isPayoutStatus } from '@domain/enums/payout-status';
import { SettlementStatus, isSettlementStatus } from '@domain/enums/settlement-status';
import { Payout } from '@domain/models/payout.model';
import { Settlement } from '@domain/models/settlement.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip label maps built from the **generated** enums
 * (`@domain/enums/settlement-status`, `@domain/enums/payout-status`), never
 * hand-written values.
 *
 * Both resources also send a localized `status_label`. The client map wins —
 * it is the only source that respects the operator's chosen UI language rather
 * than the request locale — and `status_label` is kept as the fallback for a
 * value the generated enum does not know (a backend enum case added after the
 * last `npm run gen:types`), so an unrecognised status still reads as words
 * instead of a bare integer.
 *
 * Lives at the feature root so the payout screens and the settlement screens
 * share one map instead of two near-copies.
 */
export function settlementStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [SettlementStatus.GENERATING]: i18n.instant('settlements.status.generating'),
    [SettlementStatus.CLOSED]: i18n.instant('settlements.status.closed'),
    [SettlementStatus.APPROVED]: i18n.instant('settlements.status.approved'),
    [SettlementStatus.PAYOUT_PENDING]: i18n.instant('settlements.status.payoutPending'),
    [SettlementStatus.PAID]: i18n.instant('settlements.status.paid'),
    [SettlementStatus.DISPUTED]: i18n.instant('settlements.status.disputed'),
    [SettlementStatus.FAILED]: i18n.instant('settlements.status.failed'),
  };
}

export function payoutStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [PayoutStatus.PENDING]: i18n.instant('payouts.status.pending'),
    [PayoutStatus.PROCESSING]: i18n.instant('payouts.status.processing'),
    [PayoutStatus.HELD]: i18n.instant('payouts.status.held'),
    [PayoutStatus.PAID]: i18n.instant('payouts.status.paid'),
    [PayoutStatus.FAILED]: i18n.instant('payouts.status.failed'),
    [PayoutStatus.CANCELLED]: i18n.instant('payouts.status.cancelled'),
  };
}

/**
 * `status-chip` derives polarity from `0 | 1`, which never matches an
 * int-backed lifecycle enum, so every chip here would otherwise render
 * neutral. One tone per stage: generating violet, closed cobalt, approved
 * sky, payout-pending amber, paid green, disputed orange (a reversal in
 * flight, not a failure), failed rose.
 */
export function settlementStatusVariant(status: Settlement['status']): StatusChipVariant {
  switch (status) {
    case SettlementStatus.GENERATING:
      return 'progress';
    case SettlementStatus.CLOSED:
      return 'neutral';
    case SettlementStatus.APPROVED:
      return 'info';
    case SettlementStatus.PAYOUT_PENDING:
      return 'warning';
    case SettlementStatus.PAID:
      return 'success';
    case SettlementStatus.DISPUTED:
      return 'caution';
    case SettlementStatus.FAILED:
      return 'danger';
    default:
      return 'neutral';
  }
}

/**
 * `HELD` is orange rather than neutral on purpose: it is money the platform
 * has deliberately paused, and it is the one payout state that needs an
 * operator to act (release it) before anything moves again. Failed stays
 * rose so a hold is never mistaken for a bank rejection; cancelled is gray.
 */
export function payoutStatusVariant(status: Payout['status']): StatusChipVariant {
  switch (status) {
    case PayoutStatus.PENDING:
      return 'warning';
    case PayoutStatus.PROCESSING:
      return 'progress';
    case PayoutStatus.HELD:
      return 'caution';
    case PayoutStatus.PAID:
      return 'success';
    case PayoutStatus.FAILED:
      return 'danger';
    case PayoutStatus.CANCELLED:
      return 'muted';
    default:
      return 'neutral';
  }
}

/** True when the generated enum recognises the row's status value. */
export function settlementStatusIsKnown(
  status: Settlement['status'],
): status is SettlementStatus {
  return isSettlementStatus(status);
}

export function payoutStatusIsKnown(status: Payout['status']): status is PayoutStatus {
  return isPayoutStatus(status);
}

/**
 * The one label a caller can always render: generated map first, server
 * `status_label` second, raw value last. Used by table cells, the details
 * panels and the hold/release confirmations.
 */
export function settlementStatusText(row: Settlement, i18n: I18nService): string {
  return statusText(row.status, row.status_label, settlementStatusLabels(i18n), i18n);
}

export function payoutStatusText(row: Payout, i18n: I18nService): string {
  return statusText(row.status, row.status_label, payoutStatusLabels(i18n), i18n);
}

function statusText(
  status: number | null,
  serverLabel: string | null,
  labels: Readonly<Record<string | number, string>>,
  i18n: I18nService,
): string {
  if (status === null || status === undefined) {
    return serverLabel?.trim() || i18n.instant('settlements.emptyValue');
  }

  return labels[status] ?? serverLabel?.trim() ?? String(status);
}

/**
 * `period_start`/`period_end` are `date` casts. They are rendered as a pair
 * because a settlement is only meaningful over its window; either half missing
 * degrades to the em-dash rather than to a half-open range that reads as data.
 */
export function settlementPeriodText(
  row: Settlement,
  formatDate: (value: string | null) => string,
  empty: string,
): string {
  const from = row.period_start ? formatDate(row.period_start) : null;
  const to = row.period_end ? formatDate(row.period_end) : null;
  return from && to ? `${from} – ${to}` : (from ?? to ?? empty);
}
