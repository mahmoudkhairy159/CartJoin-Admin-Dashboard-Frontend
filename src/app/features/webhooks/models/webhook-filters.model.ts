import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Webhook/App/Filters/TenantWebhookFilter.php` — the complete set of
 * methods, and therefore the complete set of legal keys.
 * `Admin\WebhookController::index` forwards `$request->all()` wholesale, so a
 * key with no matching filter method is **silently ignored** rather than
 * rejected.
 *
 * - `isActive` / `blocked` / `disabled` are `(int) $value` comparisons against
 *   `is_active` / `whereNotNull('blocked_at')` / `whereNotNull('disabled_at')`,
 *   so `0|1` is the whole domain.
 * - `event` is `whereJsonContains('events', $event)` over a **free string
 *   array** — there is no events enum class, so this is a text filter and any
 *   value the operator types is legal.
 * - `dateRange` is `whereBetween('created_at', $dates)` and is applied **only**
 *   when the value is a two-element array (`count($dates) === 2`), which is why
 *   it goes on the wire as `dateRange[0]`/`dateRange[1]`, never as a scalar.
 */
export interface WebhookFilters {
  tenantId: number;
  isActive: 0 | 1;
  event: string;
  blocked: 0 | 1;
  disabled: 0 | 1;
  dateRange: readonly [string, string];
}

export const WEBHOOK_FILTER_SPEC: FilterSpec<WebhookFilters> = {
  tenantId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  event: stringQueryValue,
  blocked: zeroOrOneQueryValue,
  disabled: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type WebhookListQuery = ListQuery<WebhookFilters>;

/**
 * **Nothing is sortable.** `TenantWebhookRepository::queryForAdmin()` applies
 * `filter($filters)` + `latest()` and never reads `sortBy`/`sortDirection`, so
 * sending sort params would put a sorted header over unsorted data.
 */
export const WEBHOOK_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `per_page` explicitly
 * (`(int) $request->integer('per_page', 15)`), so a page-size selector is
 * honest here.
 */
export const WEBHOOK_PAGE_SIZE = 15;
export const WEBHOOK_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
