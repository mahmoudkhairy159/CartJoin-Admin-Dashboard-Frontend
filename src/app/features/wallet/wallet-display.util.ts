import { I18nService } from '@core/i18n/i18n.service';
import { WalletReconciliationCaseType } from '@domain/enums/wallet-reconciliation-case-type';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';
import { WalletReconciliationCaseRow } from '@domain/models/wallet.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { EntityType } from '@shared/utils/entity-destinations';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';

/**
 * Display helpers for the reconciliation queue.
 *
 * Case rows carry **bare ints** for `status`, `severity` and `case_type` with
 * no `*_label` anywhere on the wire, so every label is mapped client-side from
 * the generated enums (`@domain/enums/wallet-reconciliation-*`). Nothing here
 * hand-writes an enum value.
 *
 * Every mapping degrades: a value the backend adds tomorrow, or a NULL, must
 * render as a neutral chip carrying the raw code — never a blank cell, never a
 * thrown "cannot read property of undefined", and never a wrong label.
 */

/** UUID v1–v8, the shape `whereUuid()` accepts. Used to fail fast client-side. */
export const WALLET_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function walletCaseStatusLabels(i18n: I18nService): Record<number, string> {
  return {
    [WalletReconciliationStatus.OPEN]: i18n.instant('wallet.cases.status.open'),
    [WalletReconciliationStatus.INVESTIGATING]: i18n.instant(
      'wallet.cases.status.investigating',
    ),
    [WalletReconciliationStatus.RESOLVED]: i18n.instant('wallet.cases.status.resolved'),
    [WalletReconciliationStatus.DISMISSED]: i18n.instant('wallet.cases.status.dismissed'),
  };
}

export function walletCaseSeverityLabels(i18n: I18nService): Record<number, string> {
  return {
    [WalletReconciliationSeverity.LOW]: i18n.instant('wallet.cases.severity.low'),
    [WalletReconciliationSeverity.MEDIUM]: i18n.instant('wallet.cases.severity.medium'),
    [WalletReconciliationSeverity.HIGH]: i18n.instant('wallet.cases.severity.high'),
    [WalletReconciliationSeverity.CRITICAL]: i18n.instant('wallet.cases.severity.critical'),
  };
}

export function walletCaseTypeLabels(i18n: I18nService): Record<number, string> {
  return {
    [WalletReconciliationCaseType.BALANCE_DRIFT]: i18n.instant('wallet.cases.type.balanceDrift'),
    [WalletReconciliationCaseType.HELD_BALANCE_DRIFT]: i18n.instant(
      'wallet.cases.type.heldBalanceDrift',
    ),
    [WalletReconciliationCaseType.STALE_HOLD]: i18n.instant('wallet.cases.type.staleHold'),
    [WalletReconciliationCaseType.CAPTURE_MISMATCH]: i18n.instant(
      'wallet.cases.type.captureMismatch',
    ),
    [WalletReconciliationCaseType.ORDER_ALLOCATION_MISMATCH]: i18n.instant(
      'wallet.cases.type.orderAllocationMismatch',
    ),
    [WalletReconciliationCaseType.REFUND_RESTORATION_MISMATCH]: i18n.instant(
      'wallet.cases.type.refundRestorationMismatch',
    ),
    [WalletReconciliationCaseType.TENANT_CURRENCY_MISMATCH]: i18n.instant(
      'wallet.cases.type.tenantCurrencyMismatch',
    ),
    [WalletReconciliationCaseType.IDEMPOTENCY_CONFLICT]: i18n.instant(
      'wallet.cases.type.idempotencyConflict',
    ),
    [WalletReconciliationCaseType.NEGATIVE_RECOVERY]: i18n.instant(
      'wallet.cases.type.negativeRecovery',
    ),
    [WalletReconciliationCaseType.INTEGRATION_FAILURE]: i18n.instant(
      'wallet.cases.type.integrationFailure',
    ),
  };
}

/**
 * The chip's `value`. `null` means "no chip" — the caller renders the em-dash
 * instead, which is the honest rendering of a NULL column.
 */
export function walletChipValue(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

/**
 * Resolution is the only success state. `DISMISSED` is deliberately *not*
 * success: a dismissed case is a judgement call, not a fixed discrepancy, and
 * colouring it green would hide it in a scan of the queue.
 *
 * An unrecognised code falls through to `neutral` — the chip then shows the raw
 * int, which is more useful to an operator opening a ticket than a guess.
 */
export function walletCaseStatusVariant(raw: unknown): StatusChipVariant {
  switch (raw) {
    case WalletReconciliationStatus.OPEN:
      return 'danger';
    case WalletReconciliationStatus.INVESTIGATING:
      return 'progress';
    case WalletReconciliationStatus.RESOLVED:
      return 'success';
    case WalletReconciliationStatus.DISMISSED:
      return 'muted';
    default:
      return 'neutral';
  }
}

/**
 * A heat ramp — low gray, medium sky, high amber, critical rose; unknown stays
 * neutral.
 *
 * The top two rungs must differ in **hue**, not only in lightness: `caution`
 * (orange) beside `danger` (rose) is close to indistinguishable on the dark
 * palette, so HIGH is amber. That in turn moves MEDIUM off amber — `warning`
 * and `caution` are the closest pair in both themes and may never sit on two
 * adjacent rungs of the same ramp — onto sky, giving four separated hues:
 * gray -> sky -> amber -> rose.
 */
export function walletCaseSeverityVariant(raw: unknown): StatusChipVariant {
  switch (raw) {
    case WalletReconciliationSeverity.LOW:
      return 'muted';
    case WalletReconciliationSeverity.MEDIUM:
      return 'info';
    case WalletReconciliationSeverity.HIGH:
      return 'warning';
    case WalletReconciliationSeverity.CRITICAL:
      return 'danger';
    default:
      return 'neutral';
  }
}

/**
 * `assigned_to_type` is a `nullableMorphs` column and the Wallet module never
 * calls `enforceMorphMap`, so the wire value is the raw PHP FQCN
 * (`Modules\Admin\App\Models\Admin`). Echoing it would leak the backend's
 * namespace layout, so it is reduced to a known actor kind through the shared
 * `actor-label` helpers — the same treatment `orders.md` specifies.
 *
 * Returns `null` when there is no assignee or the class is unrecognised; the
 * caller then renders the neutral "unassigned"/"unknown actor" copy.
 */
export function walletCaseAssigneeLabel(
  row: WalletReconciliationCaseRow,
  i18n: I18nService,
): string | null {
  if (typeof row.assigned_to_id !== 'number') {
    return null;
  }

  const key = actorLabelKey(row.assigned_to_type, 'wallet.actors');
  const kind = key ? i18n.instant(key) : i18n.instant('wallet.actors.unknown');
  return `${kind} #${row.assigned_to_id}`;
}

/** The assignee's detail destination, or `null` for an unmapped actor class. */
export function walletCaseAssigneeEntity(row: WalletReconciliationCaseRow): EntityType | null {
  return resolveActorEntityType(row.assigned_to_type);
}

/**
 * `evidence` arrives parsed (list route — the model's `array` cast) or as a raw
 * JSON **string** (show route — `DB::table()` bypasses every cast). Normalizes
 * both to something `app-json-viewer` can render, and returns the original
 * string untouched when it is not valid JSON rather than throwing.
 */
export function walletCaseEvidence(row: WalletReconciliationCaseRow): unknown {
  const evidence = row.evidence;
  if (typeof evidence !== 'string') {
    return evidence ?? null;
  }

  try {
    return JSON.parse(evidence) as unknown;
  } catch {
    return evidence;
  }
}

/** A UUID is the only id these routes accept; anything else is a guaranteed 404. */
export function isWalletUuid(value: string | null | undefined): boolean {
  return typeof value === 'string' && WALLET_UUID_PATTERN.test(value.trim());
}
