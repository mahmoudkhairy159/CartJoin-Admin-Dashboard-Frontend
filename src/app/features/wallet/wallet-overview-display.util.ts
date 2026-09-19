import { I18nService } from '@core/i18n/i18n.service';
import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { ChartColorRole } from '@shared/charts/chart-colors.util';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Display helpers for the **wallet overview** only.
 *
 * Kept separate from `wallet-display.util.ts`, which serves the reconciliation
 * queue: nothing here is about a case row, and the two files have no shared
 * mapping. Severity is the one concept both touch, and this file maps it to a
 * *chart colour role*, not to a chip variant — the chip mapping stays the
 * queue's.
 *
 * As everywhere in this feature, the wire carries **bare ints** with no
 * `*_label`, so every label comes from a generated enum
 * (`@domain/enums/wallet-account-status`) and nothing is hand-written. Every
 * mapping degrades: an unknown or NULL code renders neutral copy carrying the
 * raw value rather than a blank cell or a wrong label.
 */

/**
 * `WalletAccountStatus` → translated copy.
 *
 * `platformOverview()` only reports FROZEN and CLOSED, so ACTIVE and CLOSING
 * were previously conflated into "total minus frozen minus closed". The
 * insights breakdown names all four, which is the whole point of the tile.
 */
export function walletAccountStatusLabels(i18n: I18nService): Record<number, string> {
  return {
    [WalletAccountStatus.ACTIVE]: i18n.instant('wallet.overview.accountStatus.active'),
    [WalletAccountStatus.FROZEN]: i18n.instant('wallet.overview.accountStatus.frozen'),
    [WalletAccountStatus.CLOSING]: i18n.instant('wallet.overview.accountStatus.closing'),
    [WalletAccountStatus.CLOSED]: i18n.instant('wallet.overview.accountStatus.closed'),
  };
}

/**
 * Chip variant per account status.
 *
 * ACTIVE is the healthy state; FROZEN is a compliance hold an operator placed
 * and should see; CLOSING is a lifecycle *in progress*, so it takes the same
 * violet `progress` rung every other mid-flight state in this dashboard uses;
 * CLOSED is settled history and recedes to `muted`.
 */
export function walletAccountStatusVariant(raw: unknown): StatusChipVariant {
  switch (raw) {
    case WalletAccountStatus.ACTIVE:
      return 'success';
    case WalletAccountStatus.FROZEN:
      return 'warning';
    case WalletAccountStatus.CLOSING:
      return 'progress';
    case WalletAccountStatus.CLOSED:
      return 'muted';
    default:
      return 'neutral';
  }
}

/**
 * Severity → a **chart** colour role, for the open-cases distributed bar.
 *
 * The same heat ramp the queue's chips use, expressed in the semantic roles
 * `app-chart` resolves against the theme's custom properties. A page never
 * names a hex; this returns a role and `chart-colors.util` resolves it, so the
 * bars follow light/dark without a second palette.
 */
export function walletSeverityChartRole(raw: unknown): ChartColorRole {
  switch (raw) {
    case WalletReconciliationSeverity.LOW:
      return 'muted';
    case WalletReconciliationSeverity.MEDIUM:
      return 'warning';
    case WalletReconciliationSeverity.HIGH:
      return 'caution';
    case WalletReconciliationSeverity.CRITICAL:
      return 'negative';
    default:
      return 'info';
  }
}

/**
 * The rotation the per-currency donut paints with.
 *
 * Currencies are data, not an enum, so there is no semantic colour for "SAR".
 * The rotation is **positional and fixed**, so the same scope always paints
 * the same way between refreshes — the backend orders `by_currency` by posted
 * liability descending, so the largest slice keeps the primary hue.
 */
export const WALLET_CURRENCY_CHART_ROLES: readonly ChartColorRole[] = [
  'primary',
  'positive',
  'info',
  'progress',
  'caution',
  'warning',
  'negative',
  'muted',
];

/** The role for the nth currency slice; wraps rather than running out. */
export function walletCurrencyChartRole(index: number): ChartColorRole {
  const roles = WALLET_CURRENCY_CHART_ROLES;
  const safeIndex = Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0;
  return roles[safeIndex % roles.length] ?? 'primary';
}

/**
 * A `YYYY-MM-DD` ledger bucket, labelled for the chart axis.
 *
 * **Deliberately does not build a `Date`.** `new Date('2026-09-18')` is parsed
 * as UTC midnight and then rendered in the operator's zone, which pushes the
 * last bucket back a day for anyone west of UTC — a chart that claims movement
 * happened yesterday when it happened today. The string is sliced instead, so
 * the label is exactly the day the backend bucketed.
 */
export function walletBucketLabel(bucket: string | null | undefined): string {
  return typeof bucket === 'string' && bucket.length >= 10 ? bucket.slice(5, 10) : '';
}
