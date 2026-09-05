/**
 * `GET /dashboard/widgets/{key}?period=…` — the whole Dashboard module surface.
 *
 * Verified against `Modules/Dashboard/`:
 *
 * - `routes/admin-api.php:9` — a single route, `dashboard/widgets/{key}`.
 * - `App/Services/DashboardService.php:17` — the admin key set is a **PHP
 *   constant**, `KEYS['admin-api']`. There is no key-registry endpoint, so the
 *   frontend hardcodes the same four names; anything else is a 404.
 * - `App/Services/DashboardService.php:14` — `PERIODS` is likewise a constant,
 *   and `App/Http/Requests/WidgetRequest.php` validates `in:today,7d,30d`.
 *   `period` is `sometimes`, so an omitted param is the controller's
 *   `'today'` default.
 * - `DashboardService::widget()` throws `ModelNotFoundException` for an
 *   unknown key **or** an unknown period, which the controller maps to a
 *   **404** — never a 403 and never a session error.
 */

/** `DashboardService::KEYS['admin-api']`, in the order the landing screen shows them. */
export const DASHBOARD_WIDGET_KEYS = [
  'overview',
  'payment_health',
  'vendor_approvals',
  'support',
] as const;

export type DashboardWidgetKey = (typeof DASHBOARD_WIDGET_KEYS)[number];

/** `DashboardService::PERIODS` / `WidgetRequest` `in:today,7d,30d`. */
export const DASHBOARD_WIDGET_PERIODS = ['today', '7d', '30d'] as const;

export type DashboardWidgetPeriod = (typeof DASHBOARD_WIDGET_PERIODS)[number];

/** The controller's `$request->input('period', 'today')` fallback. */
export const DEFAULT_DASHBOARD_WIDGET_PERIOD: DashboardWidgetPeriod = 'today';

/**
 * The `overview` payload — `DashboardRepository::platformMetrics()` returned
 * whole, because `DashboardService::widget()` skips `slice()` for that key.
 *
 * `revenue` is the **only** money field: a bcmath 2-decimal **string**
 * (CLAUDE.md hard rule 6). It is rendered byte-for-byte and never routed
 * through a JS number. Everything else is an integer counter.
 *
 * Every member is optional because the payload is a raw array — no
 * `JsonResource` guarantees a key, and a repository that cannot compute a
 * metric simply omits it.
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
 * set (`DashboardService::slice()`), so one shape covers all four widgets:
 *
 * | key | slice |
 * |---|---|
 * | `payment_health` | `failed_payments` |
 * | `vendor_approvals` | `pending_vendor_approvals` |
 * | `support` | `open_support_tickets` |
 */
export type DashboardWidgetMetrics = DashboardOverviewMetrics;

/** The integer counters, as a union — used to keep tile wiring type-checked. */
export type DashboardWidgetCounter = Exclude<keyof DashboardOverviewMetrics, 'revenue'>;

/** The envelope's `data`, built inline by `DashboardService::widget()`. */
export interface DashboardWidget {
  readonly key: DashboardWidgetKey;
  readonly period: DashboardWidgetPeriod;
  /**
   * The service always emits `true` today, but it is part of the contract and
   * a future gated widget will emit `false`. Honour it as an in-band
   * "unavailable" tile rather than assuming data is present.
   */
  readonly available: boolean;
  readonly data: DashboardWidgetMetrics;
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
