import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { WebhookListQuery } from '../models/webhook-filters.model';
import { WebhookDeliveryListQuery } from '../models/webhook-delivery-filters.model';

/**
 * Only the keys `TenantWebhookFilter` implements, plus `page` and the
 * `per_page` the admin controller honours.
 *
 * `sortBy`/`sortDirection` are deliberately absent: `queryForAdmin()` applies
 * `filter()` + `latest()` and never reads them.
 */
export function webhookListParams(query: WebhookListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    isActive: query.isActive,
    event: query.event,
    blocked: query.blocked,
    disabled: query.disabled,
    // `whereBetween` runs only for a real two-element array, so the range goes
    // out as `dateRange[0]`/`dateRange[1]` rather than a comma-joined scalar.
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}

/** Only the keys `TenantWebhookDeliveryFilter` implements. Nothing is sortable. */
export function webhookDeliveryListParams(
  query: WebhookDeliveryListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    // The enum case NAME, exactly as the resource emits it; the filter upper-cases
    // and resolves it back to the int before comparing.
    status: query.status,
    tenantId: query.tenantId,
    tenantWebhookId: query.tenantWebhookId,
    eventType: query.eventType,
    // A UUID `public_id` — kept verbatim, never numeric-coerced.
    deliveryId: query.deliveryId,
    ...rangeQueryParams('dateRange', query.dateRange),
  };
}
