import { I18nService } from '@core/i18n/i18n.service';
import {
  TenantWebhook,
  WEBHOOK_ATTEMPT_TRIGGERS,
  WEBHOOK_DELIVERY_STATUSES,
  WebhookDelivery,
  WebhookDeliveryStatus,
} from '@domain/models/webhook.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Label maps and state derivations shared by the three webhook screens.
 *
 * `status` and `trigger` are **name strings**, not generated enum members
 * (see `@domain/models/webhook.model`), so their copy is owned here rather
 * than by a generated label map. Every map is built through
 * `I18nService.instant` and must be wrapped in `translatedComputed` by the
 * consumer so a runtime language switch re-renders it.
 */

export function webhookDeliveryStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return Object.fromEntries(
    WEBHOOK_DELIVERY_STATUSES.map((status) => [
      status,
      i18n.instant(`webhooks.deliveryStatus.${status.toLowerCase()}`),
    ]),
  );
}

export function webhookAttemptTriggerLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return Object.fromEntries(
    WEBHOOK_ATTEMPT_TRIGGERS.map((trigger) => [
      trigger,
      i18n.instant(`webhooks.attemptTrigger.${trigger.toLowerCase()}`),
    ]),
  );
}

/**
 * `DELIVERED` is the only good outcome. `FAILED` is rose; `EXHAUSTED` (the
 * retry budget ran out) is orange so an operator can tell "one attempt
 * bounced" from "we gave up". `PENDING` is amber and `CANCELLED` gray.
 */
export function webhookDeliveryStatusVariant(
  status: WebhookDeliveryStatus | null | undefined,
): StatusChipVariant {
  switch (status) {
    case 'PENDING':
      return 'warning';
    case 'DELIVERED':
      return 'success';
    case 'FAILED':
      return 'danger';
    case 'EXHAUSTED':
      return 'caution';
    case 'CANCELLED':
      return 'muted';
    default:
      return 'neutral';
  }
}

/**
 * The four states a registration can advertise.
 *
 * `blocked` and `auto-disabled` are **independent** and can hold at once:
 * `blocked_at` is the platform kill-switch, `disabled_at` is the failure
 * back-stop the delivery service trips after `consecutive_failures`. Unblocking
 * clears only the former, which is why they never collapse into one chip.
 */
export type WebhookState = 'blocked' | 'auto-disabled' | 'inactive' | 'active';

export function webhookStates(webhook: TenantWebhook): readonly WebhookState[] {
  const states: WebhookState[] = [];

  if (webhook.is_blocked) {
    states.push('blocked');
  }
  if (webhook.disabled_at) {
    states.push('auto-disabled');
  }
  if (states.length === 0) {
    states.push(webhook.is_active === 1 ? 'active' : 'inactive');
  }

  return states;
}

export function webhookStateLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    blocked: i18n.instant('webhooks.state.blocked'),
    'auto-disabled': i18n.instant('webhooks.state.autoDisabled'),
    inactive: i18n.instant('webhooks.state.inactive'),
    active: i18n.instant('webhooks.state.active'),
  };
}

export function webhookStateVariant(state: WebhookState): StatusChipVariant {
  switch (state) {
    case 'active':
      return 'success';
    case 'inactive':
      return 'muted';
    case 'auto-disabled':
      // The platform paused it after repeated failures — recoverable, so
      // orange rather than the rose of an operator block.
      return 'caution';
    case 'blocked':
      return 'danger';
  }
}

/**
 * True when a `FAILED` delivery's `next_retry_at` already lies in the past.
 *
 * This is **not** an error. `DeliverWebhookJob` runs with `tries = 1`, so the
 * job never retries itself; the ladder is policy-driven per attempt (jittered
 * 1m / 5m / 30m / 2h / 12h) and `RetryFailedWebhookDeliveriesJob` sweeps the
 * `maintenance` queue every five minutes. A due-but-untouched row therefore
 * means "waiting for the next sweep", or the ladder is spent — and the copy
 * says exactly that instead of flagging a fault.
 */
export function isAwaitingRetrySweep(delivery: WebhookDelivery, now = Date.now()): boolean {
  if (delivery.status !== 'FAILED' || !delivery.next_retry_at) {
    return false;
  }

  const due = Date.parse(delivery.next_retry_at);
  return Number.isFinite(due) && due <= now;
}
