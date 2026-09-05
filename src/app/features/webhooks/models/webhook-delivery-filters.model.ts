import { WEBHOOK_DELIVERY_STATUSES, WebhookDeliveryStatus } from '@domain/models/webhook.model';
import {
  FilterSpec,
  ListQuery,
  QueryValueParser,
  enumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * A positive integer carried as a **string**.
 *
 * `tenantWebhookId` is a numeric foreign key, but its filter-bar control is a
 * text input (there is no webhook `list-dropdown` on this guard to build an
 * `entity` picker from). `filter-bar`'s `textFilterValue()` only echoes a
 * `string` back into the input, so parsing this key to a `number` would leave
 * the operator staring at an empty box while the filter was active. Validating
 * as an integer and keeping the string form is the honest middle: the URL, the
 * control and the wire all agree, and `where('tenant_webhook_id', '12')`
 * compares identically server-side.
 */
export const positiveIntegerTextQueryValue: QueryValueParser<string> = (raw) => {
  const parsed = positiveIntegerQueryValue(raw);
  return parsed === undefined ? undefined : String(parsed);
};

/**
 * `Modules/Webhook/App/Filters/TenantWebhookDeliveryFilter.php` — the complete
 * set of methods, and therefore the complete set of legal keys.
 * `Admin\WebhookController::deliveries` forwards `$request->all()` wholesale.
 *
 * - `status` accepts the **case name string** (`strtoupper` + `isValidName`)
 *   or the raw int. The name is what the resource emits, so the name is what
 *   this dashboard sends — round-tripping a list row's own value.
 * - `deliveryId` is `where('public_id', $id)`: a **UUID**, never an int.
 * - `eventType` is an exact match (`where('event_type', $type)`), unlike
 *   `search`, which is a LIKE over the event type plus the webhook URL and
 *   tenant name.
 * - `dateRange` applies only for a genuine two-element array.
 */
export interface WebhookDeliveryFilters {
  status: WebhookDeliveryStatus;
  tenantId: number;
  tenantWebhookId: string;
  eventType: string;
  deliveryId: string;
  dateRange: readonly [string, string];
}

export const WEBHOOK_DELIVERY_FILTER_SPEC: FilterSpec<WebhookDeliveryFilters> = {
  // A string-backed union on the wire, so the plain string membership test
  // applies — not `intEnumQueryValue`, which would coerce `'FAILED'` to `NaN`.
  status: enumQueryValue(WEBHOOK_DELIVERY_STATUSES),
  tenantId: positiveIntegerQueryValue,
  tenantWebhookId: positiveIntegerTextQueryValue,
  eventType: stringQueryValue,
  deliveryId: stringQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type WebhookDeliveryListQuery = ListQuery<WebhookDeliveryFilters>;

/**
 * **Nothing is sortable.** `TenantWebhookDeliveryRepository::queryForAdmin()`
 * applies `filter($filters)` + `latest()` and never reads sort params.
 */
export const WEBHOOK_DELIVERY_SORTABLE_COLUMNS: readonly string[] = [];

/** `(int) $request->integer('per_page', 15)` — the selector is honest. */
export const WEBHOOK_DELIVERY_PAGE_SIZE = 15;
export const WEBHOOK_DELIVERY_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
