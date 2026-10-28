import { I18nService } from '@core/i18n/i18n.service';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionResolutionSource } from '@domain/enums/commission-resolution-source';
import { CommissionStatus } from '@domain/enums/commission-status';
import { Commission, CommissionAdjustment } from '@domain/models/commission.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { actorLabelKey } from '@shared/utils/actor-label';

/**
 * Label maps built from the **generated** enums (CLAUDE.md hard rule 7). The
 * server does send `status_label`/`type_label` and this module's `label()`
 * methods are genuinely bilingual — but the chip *variant* has to be derived
 * from the value anyway, and `resolution_source` arrives with no `_label`
 * companion at all, so mapping the value is the consistent path. The server
 * labels stay a fallback for an unrecognised value.
 */
export function commissionStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [CommissionStatus.PENDING]: i18n.instant('commissions.status.pending'),
    [CommissionStatus.AVAILABLE]: i18n.instant('commissions.status.available'),
    [CommissionStatus.SETTLED]: i18n.instant('commissions.status.settled'),
    [CommissionStatus.REVERSED]: i18n.instant('commissions.status.reversed'),
  };
}

/**
 * Settled is the terminal-good state; reversed is a reversal (orange, not the
 * rose of a failure). Pending is amber, available — earned and waiting for a
 * settlement run — is sky.
 */
export function commissionStatusVariant(status: CommissionStatus | null): StatusChipVariant {
  switch (status) {
    case CommissionStatus.PENDING:
      return 'warning';
    case CommissionStatus.AVAILABLE:
      return 'info';
    case CommissionStatus.SETTLED:
      return 'success';
    case CommissionStatus.REVERSED:
      return 'caution';
    default:
      return 'neutral';
  }
}

export function commissionResolutionSourceLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [CommissionResolutionSource.PRODUCT_RULE]: i18n.instant(
      'commissions.resolutionSource.productRule',
    ),
    [CommissionResolutionSource.CATEGORY_RULE]: i18n.instant(
      'commissions.resolutionSource.categoryRule',
    ),
    [CommissionResolutionSource.VENDOR_RULE]: i18n.instant(
      'commissions.resolutionSource.vendorRule',
    ),
    [CommissionResolutionSource.TENANT_RULE]: i18n.instant(
      'commissions.resolutionSource.tenantRule',
    ),
    [CommissionResolutionSource.VENDOR_CONTRACT]: i18n.instant(
      'commissions.resolutionSource.vendorContract',
    ),
    [CommissionResolutionSource.PLATFORM_DEFAULT]: i18n.instant(
      'commissions.resolutionSource.platformDefault',
    ),
    [CommissionResolutionSource.CONFIG_DEFAULT]: i18n.instant(
      'commissions.resolutionSource.configDefault',
    ),
  };
}

/**
 * `resolution_source` is **not** cast to the enum on the model, so an unknown
 * string can reach the wire. It renders as itself rather than as a blank cell.
 */
export function commissionResolutionSourceLabel(source: string | null, i18n: I18nService): string {
  if (!source) {
    return i18n.instant('commissions.emptyValue');
  }
  return commissionResolutionSourceLabels(i18n)[source] ?? source;
}

export function commissionAdjustmentTypeLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [CommissionAdjustmentType.REFUND]: i18n.instant('commissions.adjustmentType.refund'),
    [CommissionAdjustmentType.RETURN]: i18n.instant('commissions.adjustmentType.return'),
    [CommissionAdjustmentType.CORRECTION]: i18n.instant('commissions.adjustmentType.correction'),
    [CommissionAdjustmentType.GOODWILL]: i18n.instant('commissions.adjustmentType.goodwill'),
    [CommissionAdjustmentType.MANUAL]: i18n.instant('commissions.adjustmentType.manual'),
  };
}

/**
 * Adjustment types are not interchangeable labels; they say *why* money moved,
 * so the Type column carries its own hue per case instead of one flat cobalt:
 *
 * - `REFUND`     -> `caution`  — money in motion back to the customer, the
 *                               house tone for a reversal.
 * - `RETURN`     -> `info`     — goods came back; informational, not a risk.
 * - `CORRECTION` -> `progress` — the books are actively being put right.
 * - `GOODWILL`   -> `success`  — a deliberate credit to the vendor.
 * - `MANUAL`     -> `neutral`  — plain informational, no built-in meaning.
 *
 * `warning` and `danger` are deliberately absent: no adjustment type is an
 * error state, and `warning` would sit next to `caution` on adjacent rows.
 * The credit/debit polarity lives on the Amount cell via
 * `adjustmentAmountVariant`, so the two columns say different things.
 */
export function commissionAdjustmentTypeVariant(
  type: CommissionAdjustmentType | null,
): StatusChipVariant {
  switch (type) {
    case CommissionAdjustmentType.REFUND:
      return 'caution';
    case CommissionAdjustmentType.RETURN:
      return 'info';
    case CommissionAdjustmentType.CORRECTION:
      return 'progress';
    case CommissionAdjustmentType.GOODWILL:
      return 'success';
    case CommissionAdjustmentType.MANUAL:
      return 'neutral';
    default:
      return 'neutral';
  }
}

/**
 * `CommissionAdjustmentType::systemOnly()` returns `[1, 2]` — refund and return
 * are written only by the clawback pipeline and are rejected by
 * `StoreCommissionAdjustmentRequest` (`Rule::in(array_diff(getValues(),
 * systemOnly()))`). The create form offers exactly the remainder.
 */
export const ADMIN_ADJUSTMENT_TYPES: readonly CommissionAdjustmentType[] = [
  CommissionAdjustmentType.CORRECTION,
  CommissionAdjustmentType.GOODWILL,
  CommissionAdjustmentType.MANUAL,
];

/**
 * Sign of a signed decimal money **string**, decided textually. Comparing
 * `Number(amount) < 0` would route money through a JS number for no reason
 * (CLAUDE.md hard rule 6) and would call `'-0.00'` positive.
 */
export function adjustmentAmountSign(
  amount: string | null | undefined,
): 'debit' | 'credit' | 'zero' {
  const value = (amount ?? '').trim();
  if (!value) {
    return 'zero';
  }
  if (/^-?0+(\.0+)?$/.test(value)) {
    return 'zero';
  }
  return value.startsWith('-') ? 'debit' : 'credit';
}

/** Negative adjustments claw money back from the vendor; positive ones credit it. */
export function adjustmentAmountVariant(amount: string | null | undefined): StatusChipVariant {
  const sign = adjustmentAmountSign(amount);
  return sign === 'debit' ? 'danger' : sign === 'credit' ? 'success' : 'neutral';
}

/**
 * `actor_type` is a raw PHP FQCN (`Modules\Admin\App\Models\Admin`) echoed
 * verbatim by the resource (Constraint 10). The shared `actorLabelKey` already
 * reduces a FQCN to a basename key before matching, so the class path never
 * reaches the screen; an unrecognised actor falls back to neutral copy rather
 * than to the namespace.
 */
export function adjustmentActorLabel(
  record: Pick<CommissionAdjustment, 'actor_type' | 'actor_id'>,
  i18n: I18nService,
): string {
  const key = actorLabelKey(record.actor_type, 'commissions.actors');
  if (!key) {
    return record.actor_type
      ? i18n.instant('commissions.actors.unknown')
      : i18n.instant('commissions.actors.system');
  }

  const kind = i18n.instant(key);
  return record.actor_id ? `${kind} #${record.actor_id}` : kind;
}

/** `reason` accepts up to 2000 characters; a table cell shows the opening line. */
const REASON_MAX_CHARS = 70;

/**
 * Shortens a free-text reason for a table cell. Local to this feature rather
 * than shared: no shared truncation helper exists, and adding one is a
 * `shared/**` change this feature is not permitted to make.
 *
 * Callers keep the untruncated string in a `title`, so nothing is lost.
 */
export function truncateReason(reason: string, maxChars = REASON_MAX_CHARS): string {
  const value = reason.trim();
  return value.length > maxChars ? `${value.slice(0, maxChars).trimEnd()}…` : value;
}

/**
 * The practical percentage-vs-fixed signal. `commission_type` is a broken
 * column (Constraint 9) and must never gate rendering; a non-null
 * `commission_percentage` is what the resource actually guarantees.
 */
export function commissionIsPercentageBased(record: Commission): boolean {
  return record.commission_percentage !== null;
}
