/**
 * `GET /dashboard/widgets/{key}?period=…` — the whole Dashboard module surface.
 *
 * Verified against `Modules/Dashboard/`:
 *
 * - `routes/admin-api.php:9` — a single route, `dashboard/widgets/{key}`.
 * - `App/Services/DashboardService.php` — the admin key set is a **PHP
 *   constant**, `KEYS['admin-api']`. There is no key-registry endpoint, so the
 *   frontend hardcodes the same names; anything else is a 404.
 * - `DashboardService::PERIODS` is likewise a constant, and
 *   `App/Http/Requests/WidgetRequest.php` validates `in:today,7d,30d`.
 *   `period` is `sometimes`, so an omitted param is the controller's
 *   `'today'` default.
 * - `DashboardService::widget()` throws `ModelNotFoundException` for an
 *   unknown key **or** an unknown period, which the controller maps to a
 *   **404** — never a 403 and never a session error.
 *
 * 2026-09-11: eight composite keys were added for the landing screen. Each is
 * backed by its own `DashboardRepository::platform*()` query
 * (`DashboardService::ADMIN_COMPOSITE`) instead of a slice of the metric set.
 */

/** `DashboardService::KEYS['admin-api']`, in request order. */
export const DASHBOARD_WIDGET_KEYS = [
  'overview',
  'payment_health',
  'vendor_approvals',
  'support',
  'orders_trend',
  'orders_by_status',
  'payments_by_status',
  'top_tenants',
  'top_vendors',
  'recent_orders',
  'catalog',
  'customers',
] as const;

export type DashboardWidgetKey = (typeof DASHBOARD_WIDGET_KEYS)[number];

/** `DashboardService::PERIODS` / `WidgetRequest` `in:today,7d,30d`. */
export const DASHBOARD_WIDGET_PERIODS = ['today', '7d', '30d'] as const;

export type DashboardWidgetPeriod = (typeof DASHBOARD_WIDGET_PERIODS)[number];

/** The controller's `$request->input('period', 'today')` fallback. */
export const DEFAULT_DASHBOARD_WIDGET_PERIOD: DashboardWidgetPeriod = 'today';

/**
 * The `overview` payload — `DashboardRepository::platformMetrics()` returned
 * whole. `revenue` is the **only** money field: a bcmath 2-decimal **string**
 * (CLAUDE.md hard rule 6), rendered byte-for-byte. Everything else is an
 * integer counter. Every member is optional because the payload is a raw
 * array — no `JsonResource` guarantees a key.
 */
export interface DashboardOverviewMetrics {
  readonly revenue?: string;
  readonly orders?: number;
  readonly tenants?: number;
  readonly vendors?: number;
  readonly failed_payments?: number;
  readonly pending_vendor_approvals?: number;
  readonly open_support_tickets?: number;
}

/**
 * The three narrow keys are `array_intersect_key` slices of the same metric
 * set (`DashboardService::slice()`), so the overview shape covers all four.
 */
export type DashboardWidgetMetrics = DashboardOverviewMetrics;

/** The integer counters, as a union — used to keep tile wiring type-checked. */
export type DashboardWidgetCounter = Exclude<keyof DashboardOverviewMetrics, 'revenue'>;

/** `platformOrdersTrend()` — zero-filled buckets; hourly for `today`, daily otherwise. */
export interface DashboardTrendPoint {
  /** `YYYY-MM-DD` or `YYYY-MM-DD HH:00` in server time. */
  readonly bucket: string;
  readonly orders: number;
  /** bcmath 2dp string — paid revenue landing in this bucket. */
  readonly revenue: string;
}

export interface DashboardOrdersTrend {
  readonly granularity?: 'hour' | 'day';
  readonly points?: readonly DashboardTrendPoint[];
}

/** `platformOrdersByStatus()` — `status` is the string-backed `OrderStatus` value. */
export interface DashboardStatusBucket {
  readonly status: string;
  readonly count: number;
  /** Present on `payments_by_status` only: bcmath 2dp string. */
  readonly amount?: string;
}

export interface DashboardStatusBreakdown {
  readonly items?: readonly DashboardStatusBucket[];
}

/** `platformTopTenants()` / `platformTopVendors()` — at most five rows, best first. */
export interface DashboardTopRow {
  readonly tenant_id?: number;
  readonly vendor_id?: number;
  readonly name: string | null;
  /** bcmath 2dp string. */
  readonly revenue: string;
  readonly orders: number;
}

export interface DashboardTopList {
  readonly items?: readonly DashboardTopRow[];
}

/** `platformRecentOrders()` — the eight newest orders platform-wide. */
export interface DashboardRecentOrder {
  readonly id: number;
  readonly order_number: string;
  readonly tenant_id: number;
  readonly tenant: string | null;
  readonly vendor_id: number | null;
  readonly customer: string | null;
  readonly status: string;
  readonly payment_status: string;
  /** bcmath 2dp string. */
  readonly grand_total: string;
  readonly created_at: string | null;
}

export interface DashboardRecentOrders {
  readonly items?: readonly DashboardRecentOrder[];
}

/** `platformCatalog()` — period-independent catalog health counters. */
export interface DashboardCatalog {
  readonly products?: number;
  readonly active_products?: number;
  readonly products_under_review?: number;
  readonly categories?: number;
  readonly brands?: number;
  readonly pending_reviews?: number;
}

/** `platformCustomers()` — population counters; only `new_users` honours the period. */
export interface DashboardCustomers {
  readonly users?: number;
  readonly new_users?: number;
  readonly active_tenants?: number;
  readonly active_vendors?: number;
  readonly approved_vendor_links?: number;
  readonly pending_vendor_approvals?: number;
}

export interface DashboardWidgetDataByKey {
  overview: DashboardOverviewMetrics;
  payment_health: DashboardWidgetMetrics;
  vendor_approvals: DashboardWidgetMetrics;
  support: DashboardWidgetMetrics;
  orders_trend: DashboardOrdersTrend;
  orders_by_status: DashboardStatusBreakdown;
  payments_by_status: DashboardStatusBreakdown;
  top_tenants: DashboardTopList;
  top_vendors: DashboardTopList;
  recent_orders: DashboardRecentOrders;
  catalog: DashboardCatalog;
  customers: DashboardCustomers;
}

export type DashboardWidgetData = DashboardWidgetDataByKey[DashboardWidgetKey];

/** The envelope's `data`, built inline by `DashboardService::widget()`. */
export interface DashboardWidget<K extends DashboardWidgetKey = DashboardWidgetKey> {
  readonly key: K;
  readonly period: DashboardWidgetPeriod;
  /**
   * The service always emits `true` today, but it is part of the contract and
   * a future gated widget will emit `false`. Honour it as an in-band
   * "unavailable" tile rather than assuming data is present.
   */
  readonly available: boolean;
  readonly data: DashboardWidgetDataByKey[K];
  readonly generated_at: string;
  /** `config('dashboard.cache_ttl_seconds', 300)` — the server-side cache TTL. */
  readonly cache_ttl_seconds: number;
}

export function isDashboardWidgetKey(value: unknown): value is DashboardWidgetKey {
  return (DASHBOARD_WIDGET_KEYS as readonly unknown[]).includes(value);
}

export function isDashboardWidgetPeriod(value: unknown): value is DashboardWidgetPeriod {
  return (DASHBOARD_WIDGET_PERIODS as readonly unknown[]).includes(value);
}
