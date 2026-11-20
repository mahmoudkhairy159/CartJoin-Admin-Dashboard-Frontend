import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { RefundDestination } from '@domain/enums/refund-destination';
import { RefundFundingRail } from '@domain/enums/refund-funding-rail';
import { RefundStatus } from '@domain/enums/refund-status';
import { Refund } from '@domain/models/refund.model';
import { I18nService } from '@core/i18n/i18n.service';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip label maps built from the **generated** enums. `RefundStatus` and
 * `RefundDestination` are int-backed; the backend `*_label` fields return
 * translation keys, so real en/ar copy is owned here (CLAUDE.md "Generated
 * code").
 *
 * Lives at the feature root (not under `pages/`) so other features — an
 * order or payment detail tab embedding refund status — can depend on the
 * Refunds feature's public surface without reaching into its page-internal
 * files (mirrors `payments/payment-display.util.ts`).
 */
export function refundStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return withEnumColors(RefundStatus, {
    [RefundStatus.PENDING]: i18n.instant('refunds.status.pending'),
    [RefundStatus.MANUAL_PENDING]: i18n.instant('refunds.status.manualPending'),
    [RefundStatus.SUCCEEDED]: i18n.instant('refunds.status.succeeded'),
    [RefundStatus.FAILED]: i18n.instant('refunds.status.failed'),
  });
}

export function refundDestinationLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(RefundDestination, {
    [RefundDestination.ORIGINAL_PAYMENT]: i18n.instant('refunds.destination.originalPayment'),
    [RefundDestination.WALLET]: i18n.instant('refunds.destination.wallet'),
  });
}

/**
 * The rail carrying the refund money (`RefundResource::funding_rail`,
 * int-backed on the wire; `null` while the settling leg is unassigned). Built
 * from the generated enum — never hand-transcribed (CLAUDE.md rule 7).
 */
export function refundFundingRailLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(RefundFundingRail, {
    [RefundFundingRail.EXTERNAL]: i18n.instant('refunds.fundingRail.external'),
    [RefundFundingRail.WALLET]: i18n.instant('refunds.fundingRail.wallet'),
    [RefundFundingRail.GIFT_CARD]: i18n.instant('refunds.fundingRail.giftCard'),
  });
}

/**
 * Human order number from the `order` embed (both endpoints eager-load it),
 * degrading to `#<id>` for a row the API left unloaded. `order_id` is
 * non-nullable, so there is always something to show.
 */
export function refundOrderLabel(refund: Refund): string {
  return refund.order?.order_number?.trim() || `#${refund.order_id}`;
}

/**
 * Owning tenant name. Preference order: the `tenant` embed's translated
 * `name` → the cached session-wide `TenantLookup` → the tenant's plain `code`
 * column → `#<id>`.
 */
export function refundTenantLabel(
  refund: Refund,
  lookupName: (id: number) => string | null | undefined,
): string {
  return (
    refund.tenant?.name?.trim() ||
    lookupName(refund.tenant_id)?.trim() ||
    refund.tenant?.code?.trim() ||
    `#${refund.tenant_id}`
  );
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function refundStatusVariant(status: Refund['status'] | null): StatusChipVariant {
  switch (status) {
    case RefundStatus.PENDING:
      return 'warning';
    case RefundStatus.MANUAL_PENDING:
      return 'warning';
    case RefundStatus.SUCCEEDED:
      return 'success';
    case RefundStatus.FAILED:
      return 'danger';
    default:
      return 'neutral';
  }
}
