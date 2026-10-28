import { PermissionKey } from '@core/authorization/permission-keys';
import {
  WalletCaseSeverityBucket,
  WalletHoldPressure,
  WalletLedgerVolumeBucket,
} from '@domain/models/wallet.model';
import { ChartAxisSeries } from '@shared/components/chart/chart.component';

import { walletChipValue } from '../../wallet-display.util';

/** The three aggregates this screen composes, each with its own lifecycle. */
export type WalletOverviewSource = 'overview' | 'insights' | 'recentCases';

/** The windows `WalletController::insights()` validates (`min:7 max:90`). */
export const WALLET_OVERVIEW_PERIODS = [7, 30, 90] as const;
export type WalletOverviewPeriod = (typeof WALLET_OVERVIEW_PERIODS)[number];
export const DEFAULT_WALLET_OVERVIEW_PERIOD: WalletOverviewPeriod = 30;

/** How many cases the "latest open" panel asks for — a glance, not a queue. */
export const RECENT_CASE_LIMIT = 5;

/** One row of the "needs attention" panel. */
export interface WalletAttentionRow {
  readonly id: string;
  readonly icon: string;
  readonly labelKey: string;
  readonly count: number;
  /** A money string when the row has an amount behind it; never parsed. */
  readonly amount: string | null;
  readonly tone: 'danger' | 'warning' | 'neutral';
  /** Absent when this surface has no screen to send the operator to. */
  readonly link: readonly string[] | null;
  readonly permission: PermissionKey | null;
}

/** Everything {@link walletAttentionRows} derives from, resolved by the component. */
export interface WalletAttentionInput {
  readonly openCases: number;
  readonly holds: WalletHoldPressure;
  readonly casesLink: readonly string[];
  readonly reconciliationPermission: PermissionKey | null;
}

/**
 * An empty severity is still a bar's worth of information only when
 * something else is non-zero; a fully clear queue renders the empty state.
 */
export function nonEmptySeverityBuckets(
  buckets: readonly WalletCaseSeverityBucket[],
): readonly WalletCaseSeverityBucket[] {
  return buckets.filter((bucket) => (bucket.cases ?? 0) > 0);
}

/**
 * Credit and debit volume per day.
 *
 * `Number(...)` here is the **one** permitted money coercion: it places a
 * point on a canvas and is never displayed, summed or compared. Every figure
 * the operator reads stays the backend's string.
 */
export function ledgerSeriesFor(
  buckets: readonly WalletLedgerVolumeBucket[],
  creditsLabel: string,
  debitsLabel: string,
): ChartAxisSeries {
  return [
    {
      name: creditsLabel,
      type: 'column',
      data: buckets.map((bucket) => Number(bucket.credit_amount ?? 0)),
    },
    {
      name: debitsLabel,
      type: 'column',
      data: buckets.map((bucket) => Number(bucket.debit_amount ?? 0)),
    },
  ];
}

export function severitySeriesFor(
  buckets: readonly WalletCaseSeverityBucket[],
  label: string,
): ChartAxisSeries {
  return [
    {
      name: label,
      data: buckets.map((bucket) => bucket.cases ?? 0),
    },
  ];
}

export function severityCategoriesFor(
  buckets: readonly WalletCaseSeverityBucket[],
  labels: Record<number, string>,
  emptyValue: string,
): readonly string[] {
  return buckets.map((bucket) => accountSafeLabel(labels, bucket.severity, emptyValue));
}

/**
 * Always rendered, never conditional.
 *
 * The old screen hid its only drill-down whenever `open_cases` was zero —
 * that is, precisely when an operator most wants to see the clean zero
 * confirmed. Each row states its figure either way; only the destination is
 * permission-gated.
 */
export function walletAttentionRows(input: WalletAttentionInput): readonly WalletAttentionRow[] {
  const holds = input.holds;
  return [
    {
      id: 'open-cases',
      icon: 'ri-alarm-warning-line',
      labelKey: 'wallet.overview.attention.openCases',
      count: input.openCases,
      amount: null,
      tone: input.openCases > 0 ? 'danger' : 'neutral',
      link: input.casesLink,
      permission: input.reconciliationPermission,
    },
    {
      id: 'overdue-holds',
      icon: 'ri-timer-flash-line',
      labelKey: 'wallet.overview.attention.overdueHolds',
      count: figureOf(holds.overdue),
      amount: moneyOf(holds.overdue_amount),
      tone: figureOf(holds.overdue) > 0 ? 'danger' : 'neutral',
      // No admin hold list exists on this guard, so the row reports and
      // stops rather than offering a link to a screen that is not there.
      link: null,
      permission: null,
    },
    {
      id: 'expiring-holds',
      icon: 'ri-hourglass-line',
      labelKey: 'wallet.overview.attention.expiringHolds',
      count: figureOf(holds.expiring_24h),
      amount: moneyOf(holds.expiring_24h_amount),
      tone: figureOf(holds.expiring_24h) > 0 ? 'warning' : 'neutral',
      link: null,
      permission: null,
    },
    {
      id: 'pending-adjustments',
      icon: 'ri-file-list-3-line',
      labelKey: 'wallet.overview.attention.pendingAdjustments',
      count: figureOf(holds.pending_adjustments),
      amount: moneyOf(holds.pending_adjustment_amount),
      tone: figureOf(holds.pending_adjustments) > 0 ? 'warning' : 'neutral',
      link: null,
      permission: null,
    },
  ];
}

/**
 * Share of accounts at a status, for the Tagus progress bar.
 *
 * Counts only — no money is routed through this. The floor of 2 keeps a
 * non-zero status from rendering as an invisible sliver.
 */
export function statusShareOf(total: number, accounts: number | null | undefined): number {
  const value = accounts ?? 0;
  if (total <= 0 || value <= 0) {
    return 0;
  }
  return Math.max(2, Math.round((value / total) * 100));
}

/** An overview counter coerced from the raw column; a missing column is zero. */
export function rawCount(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function accountSafeLabel(
  labels: Record<number, string>,
  raw: unknown,
  emptyValue: string,
): string {
  const value = walletChipValue(raw);
  return value === null ? emptyValue : (labels[value] ?? String(value));
}

function figureOf(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function moneyOf(value: string | null | undefined): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}
