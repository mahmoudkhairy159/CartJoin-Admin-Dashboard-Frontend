import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LoyaltyRiskAlertStatus,
  LoyaltyRiskAlertStatusValues,
} from '@domain/enums/loyalty-risk-alert-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { actorLabelKey } from '@shared/utils/actor-label';
import {
  LoyaltyRiskAlertSeverity,
  LoyaltyRiskAlertSeverityValues,
  LoyaltyRiskAlertType,
  LoyaltyRiskAlertTypeValues,
  isLoyaltyRiskAlertSeverity,
  isLoyaltyRiskAlertType,
} from './loyalty-risk-alert-enums';

/**
 * Shared presentation for the three loyalty screens.
 *
 * **None of the three responses carries a single human-readable string** — no
 * `message`, no `*_label`, no localised enum label. `LoyaltyRiskAlertStatus::
 * label()` exists but derives its text mechanically from the case name
 * (`str($this->name)->replace('_',' ')->title()`), is English-only, and never
 * reaches the wire because the rows are raw models. Every label on these
 * screens is therefore owned here and resolved through the frontend catalogue.
 */

/** Formats an integer point count with locale grouping separators. */
export function formatPoints(value: number | null | undefined, locale: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  // Integer formatter, never a currency one: `currency_id` is permanently null
  // on this surface and points have no monetary valuation (Constraint 5).
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}

/**
 * Signed figures (`negative_points`, `difference`, `lot_difference`,
 * `reserved_difference`) rendered with an explicit sign so a drift reads as a
 * drift at a glance. Templates isolate the result in `<bdi dir="ltr">` so the
 * leading minus is not flipped to a trailing one under RTL.
 */
export function formatSignedPoints(value: number | null | undefined, locale: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    signDisplay: 'exceptZero',
  }).format(value);
}

export function loyaltyRiskAlertStatusLabels(i18n: I18nService): Readonly<Record<number, string>> {
  return withEnumColors(
    LoyaltyRiskAlertStatus,
    Object.fromEntries(
      LoyaltyRiskAlertStatusValues.map((value) => [
        value,
        i18n.instant(`loyalty.riskAlerts.status.${value}`),
      ]),
    ),
  );
}

export function loyaltyRiskAlertTypeLabels(i18n: I18nService): Readonly<Record<number, string>> {
  return withEnumColors(
    LoyaltyRiskAlertType,
    Object.fromEntries(
      LoyaltyRiskAlertTypeValues.map((value) => [
        value,
        i18n.instant(`loyalty.riskAlerts.type.${value}`),
      ]),
    ),
  );
}

export function loyaltyRiskAlertSeverityLabels(
  i18n: I18nService,
): Readonly<Record<number, string>> {
  return withEnumColors(
    LoyaltyRiskAlertSeverity,
    Object.fromEntries(
      LoyaltyRiskAlertSeverityValues.map((value) => [
        value,
        i18n.instant(`loyalty.riskAlerts.severity.${value}`),
      ]),
    ),
  );
}

/**
 * A value outside the documented set is not an error — the migration comment is
 * the only contract and a later backend change could add a case without telling
 * us. Unknown values render as `#7` in a neutral chip (Constraint 6).
 */
export function loyaltyRiskAlertTypeLabel(
  value: number | null | undefined,
  labels: Readonly<Record<number, string>>,
  fallback: string,
): string {
  if (value === null || value === undefined) {
    return fallback;
  }
  return isLoyaltyRiskAlertType(value) ? (labels[value] ?? `#${value}`) : `#${value}`;
}

export function loyaltyRiskAlertSeverityLabel(
  value: number | null | undefined,
  labels: Readonly<Record<number, string>>,
  fallback: string,
): string {
  if (value === null || value === undefined) {
    return fallback;
  }
  return isLoyaltyRiskAlertSeverity(value) ? (labels[value] ?? `#${value}`) : `#${value}`;
}

export function loyaltyRiskAlertStatusLabel(
  value: number | null | undefined,
  labels: Readonly<Record<number, string>>,
  fallback: string,
): string {
  if (value === null || value === undefined) {
    return fallback;
  }
  return labels[value] ?? `#${value}`;
}

/** Open work is the finding; a closed alert is not a success, just closed. */
export function loyaltyRiskAlertStatusVariant(value: number | null | undefined): StatusChipVariant {
  switch (value) {
    case LoyaltyRiskAlertStatus.OPEN:
      return 'danger';
    case LoyaltyRiskAlertStatus.INVESTIGATING:
      return 'warning';
    case LoyaltyRiskAlertStatus.RESOLVED:
      return 'success';
    case LoyaltyRiskAlertStatus.DISMISSED:
      return 'muted';
    default:
      return 'neutral';
  }
}

/** Low gray, medium amber, high rose; unknown severities stay neutral. */
export function loyaltyRiskAlertSeverityVariant(
  value: number | null | undefined,
): StatusChipVariant {
  switch (value) {
    case LoyaltyRiskAlertSeverity.LOW:
      return 'muted';
    case LoyaltyRiskAlertSeverity.MEDIUM:
      return 'warning';
    case LoyaltyRiskAlertSeverity.HIGH:
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function loyaltyRiskAlertTypeVariant(value: number | null | undefined): StatusChipVariant {
  switch (value) {
    case LoyaltyRiskAlertType.NEGATIVE_BREACH:
      return 'danger';
    case LoyaltyRiskAlertType.REFUND_ABUSE:
      return 'danger';
    case LoyaltyRiskAlertType.VELOCITY:
      return 'warning';
    case LoyaltyRiskAlertType.MANUAL:
      return 'neutral';
    default:
      return 'neutral';
  }
}

/**
 * `evidence` keys are English snake_case identifiers straight from the
 * database and must never be printed raw. Only the reconciliation key set is
 * known (`recordMismatch()`); `app-json-viewer` humanizes anything else rather
 * than failing, which is what keeps an alert written by a future code path
 * renderable.
 */
export function loyaltyEvidenceLabels(i18n: I18nService): Readonly<Record<string, string>> {
  const keys = [
    'cached_balance',
    'ledger_sum',
    'difference',
    'lot_remaining_sum',
    'lot_difference',
    'cached_reserved',
    'active_reservation_sum',
    'reserved_difference',
  ] as const;

  return Object.fromEntries(
    keys.map((key) => [key, i18n.instant(`loyalty.riskAlerts.evidence.${key}`)]),
  );
}

/**
 * `assigned_type` / `resolver_type` are `nullableMorphs` on a module that does
 * not call `enforceMorphMap`, so they arrive as raw PHP FQCNs
 * (`Modules\Admin\App\Models\Admin`). That string must never reach the screen.
 * `actorLabelKey` (shared) already reduces an FQCN to a basename key and
 * returns `null` for an unrecognised one — no local FQCN mapper is needed.
 *
 * On this surface these columns are in practice always `null`: no admin route
 * assigns or resolves an alert (Known Limitations).
 */
export function loyaltyActorLabel(
  type: string | null | undefined,
  i18n: I18nService,
): string | null {
  if (!type) {
    return null;
  }
  const key = actorLabelKey(type, 'loyalty.riskAlerts.actors');
  return key ? i18n.instant(key) : i18n.instant('loyalty.riskAlerts.actors.unknown');
}
