/**
 * Outbound tenant webhooks as the **platform admin** guard serializes them.
 *
 * Source of truth:
 * `Modules/Webhook/App/Http/Resources/Admin/Webhook/AdminWebhookResource.php`
 * (which extends `Tenant/Webhook/TenantWebhookResource`) and
 * `AdminWebhookDeliveryResource` (extends `TenantWebhookDeliveryResource`).
 *
 * Two contract details drive the typings below and are easy to get wrong:
 *
 * 1. A delivery `id` is the model's **UUID `public_id`**, not its integer key
 *    (`'id' => $this->public_id`). It is a `string` everywhere — never coerced
 *    to a number, never validated with a numeric route-param helper.
 * 2. `status` and `trigger` are int-backed PHP enums that are serialized by
 *    **case name** (`$this->status?->name`). The generated int-backed enums in
 *    `@domain/enums` therefore cannot parse the wire value, so the unions are
 *    hand-written here — the same exception `export-job.model.ts` documents for
 *    `AdminExportJobStatus`.
 */

/**
 * Wire values are enum NAME strings (`TenantWebhookDeliveryStatus::$name`), so
 * the int-backed generated enum cannot parse them. Hand-written for the same
 * reason as `ExportJobStatus` in `export-job.model.ts`.
 */
export type WebhookDeliveryStatus = 'PENDING' | 'DELIVERED' | 'FAILED' | 'EXHAUSTED' | 'CANCELLED';

export const WEBHOOK_DELIVERY_STATUSES: readonly WebhookDeliveryStatus[] = [
  'PENDING',
  'DELIVERED',
  'FAILED',
  'EXHAUSTED',
  'CANCELLED',
] as const;

/**
 * Wire values are enum NAME strings (`WebhookAttemptTrigger::$name`) — same
 * hand-written-union reason as {@link WebhookDeliveryStatus}.
 */
export type WebhookAttemptTrigger = 'AUTOMATIC' | 'MANUAL' | 'TEST';

export const WEBHOOK_ATTEMPT_TRIGGERS: readonly WebhookAttemptTrigger[] = [
  'AUTOMATIC',
  'MANUAL',
  'TEST',
] as const;

/**
 * One tenant webhook registration.
 *
 * **The signing secret is never serialized** — neither the tenant nor the admin
 * resource emits it, and there is no reveal/rotate route on this guard. Do not
 * build a reveal affordance.
 *
 * `is_blocked` (platform kill-switch, `blocked_at !== null`) and `disabled_at`
 * (automatic disablement after `consecutive_failures`) are **independent**
 * states: unblocking clears only the block stamps.
 */
export interface TenantWebhook {
  id: number;
  tenant_id: number;
  url: string;
  /**
   * Free string array of event names (`order.placed`, `payment.succeeded`, …).
   * There is **no events enum class** in the backend — `WebhookEventCatalog` is
   * a support class, not a backed enum — so unknown values must render, not
   * throw.
   */
  events: readonly string[];
  is_active: 0 | 1;
  is_blocked: boolean;
  block_reason: string | null;
  consecutive_failures: number;
  failure_started_at: string | null;
  /** Automatic failure back-stop. An unblock does **not** clear this. */
  disabled_at: string | null;
  secret_last_rotated_at: string | null;
  last_triggered_at: string | null;
  last_status_code: number | null;
  /** Admin-only additions on top of the tenant resource. */
  blocked_at: string | null;
  blocked_by_admin_id: number | null;
  created_at: string | null;
  updated_at: string | null;
}

/** One HTTP attempt inside a delivery (`TenantWebhookDeliveryAttemptResource`). */
export interface WebhookMetrics {
  attempts_24h: number;
  success_rate_24h: number | null;
  average_duration_ms_24h: number | null;
  backlog: number;
  overdue: number;
}

export interface WebhookDeliveryAttempt {
  /** The attempt's own integer key — unlike the delivery, this is not a UUID. */
  id: number;
  attempt_number: number;
  trigger: WebhookAttemptTrigger | null;
  requested_by_type: string | null;
  requested_by_id: number | null;
  destination_origin?: string | null;
  duration_ms?: number | null;
  failure_code?: string | null;
  signed_at?: string | null;
  signing_key_version?: number | null;
  http_status_code: number | null;
  response_body: string | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
}

/**
 * One queued/attempted delivery of an event to a webhook.
 *
 * `attempts` is present only on the show response
 * (`TenantWebhookDeliveryRepository::findForAdmin()` eager-loads `attempts`;
 * `queryForAdmin()` does not), so it is optional.
 *
 * `manual_replay_count` counts **tenant-side** replays. There is no admin
 * replay route — do not offer one.
 */
export interface WebhookDelivery {
  /** UUID `public_id`, not the integer key. Always a string. */
  id: string;
  tenant_id: number;
  webhook_id: number;
  /**
   * Display-only: `TenantWebhook` has no name column, so its URL is the
   * readable reference (`whenLoaded('webhook')` — always loaded on the admin
   * delivery queries).
   */
  webhook_url?: string | null;
  event_type: string;
  schema_version: number;
  occurred_at: string | null;
  /** Outbound JSON body, free-form — rendered as-is by `app-json-viewer`. */
  payload: unknown;
  status: WebhookDeliveryStatus | null;
  http_status_code: number | null;
  response_body: string | null;
  last_error: string | null;
  attempt_count: number;
  manual_replay_count: number;
  next_retry_at: string | null;
  is_overdue?: boolean;
  replay_until?: string | null;
  payload_purged_at?: string | null;
  delivered_at: string | null;
  exhausted_at: string | null;
  attempts?: readonly WebhookDeliveryAttempt[];
  created_at: string | null;
}

/** `BlockWebhookRequest`: `reason` required, max 500; `tenant_id` prohibited. */
export interface WebhookBlockPayload {
  reason: string;
}
