/**
 * The Reports contract, transcribed from source (reports.md, verified
 * 2026-09-04 against `Modules/Reports/`).
 *
 * The ten report types are a **hand-written union, not a generated enum**:
 * `ReportsServiceProvider::register()` builds the generator map from a PHP
 * array literal, and there is no backed enum anywhere in the module — so
 * `bun run gen:types` has nothing to emit and nothing to import
 * (CLAUDE.md hard rule 7 concerns generated enums; this genuinely is not one).
 */

export const REPORT_TYPES = [
  'revenue',
  'orders',
  'inventory',
  'coupons',
  'payments',
  'shipping',
  'products',
  'users',
  'refunds',
  'profit',
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

/**
 * Client-side type validation, and it is load-bearing.
 *
 * An unknown `{type}` does **not** 404. `ReportService::read()` answers
 * `200 { available: false, reason: 'not_yet_available' }` for anything missing
 * from the generator map — which is exactly what a real report with no snapshot
 * yet returns. A typo and a genuinely ungenerated report are indistinguishable
 * on the wire, so the union is checked *before* the request is issued and a bad
 * type renders not-found instead of a misleading "not generated yet".
 */
export function isReportType(value: unknown): value is ReportType {
  return typeof value === 'string' && (REPORT_TYPES as readonly string[]).includes(value);
}

/** `period` — the only granularity the controller accepts; anything else is a 422 via `abort`. */
export const REPORT_PERIODS = ['daily', 'weekly', 'monthly'] as const;

export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export function isReportPeriod(value: unknown): value is ReportPeriod {
  return typeof value === 'string' && (REPORT_PERIODS as readonly string[]).includes(value);
}

/** The controller's own default (`$request->input('period', 'daily')`). */
export const DEFAULT_REPORT_PERIOD: ReportPeriod = 'daily';

/**
 * The complete query surface: `period`, `from`, `to`. There is no `tenantId`,
 * no pagination and no sort on any of the three routes — reports are
 * platform-wide by construction (`showReport(..., $tenantId = null, ...)`).
 */
export interface ReportQuery {
  period?: ReportPeriod;
  /** `Y-m-d`. Defaults server-side to today. */
  from?: string;
  /** `Y-m-d`, must be `>= from`. Defaults server-side to `from`. */
  to?: string;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isReportDate(value: unknown): value is string {
  return typeof value === 'string' && DATE_PATTERN.test(value);
}

/**
 * Mirrors the controller's `abort_unless(... && $start <= $end, 422)`. Checked
 * client-side so an inverted range is a form message rather than a bare 422.
 */
export function isValidReportRange(from?: string | null, to?: string | null): boolean {
  if (!from && !to) {
    return true;
  }
  if (!from || !to) {
    // Only one half supplied: the server fills the other from its own default,
    // which silently reframes the period. Refuse, as commission reports do.
    return false;
  }
  return isReportDate(from) && isReportDate(to) && from <= to;
}

/** One row of `products.top_products` — at most ten, ordered by revenue desc. */
export interface TopProductRow {
  product_id: number | string | null;
  name: string | null;
  quantity: number;
  /** bcmath 2dp string. */
  revenue: string;
  /** bcmath 2dp string. */
  refunded: string;
}

/**
 * The aggregate body. Keys differ per type and the backend may add more, so it
 * stays an open record: the screen renders what arrived rather than dropping
 * anything it was not compiled against.
 */
export type ReportAggregate = Record<string, unknown>;

interface ReportSnapshot {
  report_type: string;
  available: true;
  period_start?: string;
  period_end?: string;
  generated_at?: string;
  data: ReportAggregate;
}

interface ReportUnavailable {
  report_type: string;
  available: false;
  /** `not_yet_available` today; treated as an opaque string. */
  reason: string;
}

export type ReportResponse = ReportSnapshot | ReportUnavailable;

/**
 * Tolerant reader for `GET /reports/{type}`.
 *
 * `available` is the only discriminator, and a missing/false value is an
 * in-band "no snapshot yet" — **HTTP 200, not an error and not a 404**. The
 * snapshot row stores the full envelope in its `data` column, so the aggregate
 * sits one level down at `data.data`.
 */
export function parseReportResponse(value: unknown, requested: ReportType): ReportResponse {
  if (!isRecord(value)) {
    return { report_type: requested, available: false, reason: 'not_yet_available' };
  }

  const reportType = typeof value['report_type'] === 'string' ? value['report_type'] : requested;

  if (value['available'] !== true) {
    return {
      report_type: reportType,
      available: false,
      reason: typeof value['reason'] === 'string' ? value['reason'] : 'not_yet_available',
    };
  }

  return {
    report_type: reportType,
    available: true,
    period_start: typeof value['period_start'] === 'string' ? value['period_start'] : undefined,
    period_end: typeof value['period_end'] === 'string' ? value['period_end'] : undefined,
    ...(typeof value['generated_at'] === 'string' ? { generated_at: value['generated_at'] } : {}),
    data: isRecord(value['data']) ? value['data'] : {},
  };
}

/**
 * Money keys across the ten generators (`DatabaseReportGenerator`). Every one is
 * produced by `bcadd(...)`/`bcsub(...)` and arrives as a **2dp string**; none
 * may be routed through a JS `number` (CLAUDE.md hard rule 6). Membership here
 * only decides presentation — the value is printed verbatim either way.
 */
export const REPORT_MONEY_FIELDS: ReadonlySet<string> = new Set([
  'paid_total',
  'refunded_total',
  'net_revenue',
  'discount_total',
  'gross_sales',
  'net_sales',
  'refunds',
  'discounts',
  'tax_collected',
  'shipping_collected',
  'commission_earned',
  'commission_reversed',
  'commission_adjustments',
  'manual_vendor_adjustments',
  'commission_charged',
  'net_commission',
  'vendor_payable',
  'vendor_earnings',
  'platform_profit',
  'first_party_sales',
  'tenant_profit',
  'pending_total',
  'credit_note_total',
]);

/** Keys whose value is a breakdown map of `lowercased_enum_name → count`. */
export const REPORT_BREAKDOWN_FIELDS: ReadonlySet<string> = new Set([
  'by_status',
  'by_provider',
  'by_destination',
]);

export interface ReportBreakdown {
  key: string;
  entries: readonly { key: string; count: number }[];
  total: number;
}

export interface ReportMetric {
  key: string;
  /** Always a string: money stays verbatim, counts are stringified for display only. */
  value: string;
  money: boolean;
}

export interface ReportSections {
  metrics: readonly ReportMetric[];
  breakdowns: readonly ReportBreakdown[];
  topProducts: readonly TopProductRow[];
  couponTables: readonly { key: string; rows: readonly Record<string, unknown>[] }[];
}

export function toReportSections(aggregate: ReportAggregate): ReportSections {
  const metrics: ReportMetric[] = [];
  const breakdowns: ReportBreakdown[] = [];
  let topProducts: readonly TopProductRow[] = [];
  const couponTables: { key: string; rows: readonly Record<string, unknown>[] }[] = [];

  for (const [key, value] of Object.entries(aggregate)) {
    if (
      key === 'campaigns' ||
      key === 'campaign_vendors' ||
      key === 'currency_totals' ||
      key === 'currency_rows' ||
      key === 'batches' ||
      key === 'batch_vendors'
    ) {
      const rows = Array.isArray(value) ? value.filter(isRecord) : [];
      if (rows.length > 0) {
        couponTables.push({ key, rows });
      }
      continue;
    }
    if (key === 'top_products') {
      topProducts = Array.isArray(value) ? value.map(toTopProductRow) : [];
      continue;
    }

    if (isRecord(value)) {
      // Breakdown keys are lowercased enum NAMES the backend derived at query
      // time (`strtolower($case->name)`), plus a raw int fallback when an enum
      // no longer has a case for a stored value. Both are plain strings here.
      const entries = Object.entries(value)
        .map(([bucket, count]) => ({ key: bucket, count: toCount(count) }))
        .sort((a, b) => b.count - a.count);
      breakdowns.push({
        key,
        entries,
        total: entries.reduce((sum, entry) => sum + entry.count, 0),
      });
      continue;
    }

    if (value === null || value === undefined || Array.isArray(value)) {
      continue;
    }

    metrics.push({
      key,
      value: String(value),
      money: REPORT_MONEY_FIELDS.has(key),
    });
  }

  return { metrics, breakdowns, topProducts, couponTables };
}

function toTopProductRow(value: unknown): TopProductRow {
  const record = isRecord(value) ? value : {};
  return {
    product_id:
      typeof record['product_id'] === 'number' || typeof record['product_id'] === 'string'
        ? record['product_id']
        : null,
    name: typeof record['name'] === 'string' ? record['name'] : null,
    quantity: toCount(record['quantity']),
    // Money stays exactly as it arrived; `String()` is not arithmetic.
    revenue:
      typeof record['revenue'] === 'string'
        ? record['revenue']
        : String(record['revenue'] ?? '0.00'),
    refunded:
      typeof record['refunded'] === 'string'
        ? record['refunded']
        : String(record['refunded'] ?? '0.00'),
  };
}

function toCount(value: unknown): number {
  return typeof value === 'number' ? value : Number.parseInt(String(value ?? 0), 10) || 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
