import { I18nService } from '@core/i18n/i18n.service';
import { webhookEventLabel } from '../webhook-event-label.pipe';
import { WEBHOOK_DELIVERY_STATUSES, WebhookDelivery } from '@domain/models/webhook.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { webhookDeliveryStatusLabels } from '../webhook-display.util';

export { webhookDeliveryStatusLabels, webhookDeliveryStatusVariant } from '../webhook-display.util';

/**
 * A delivery id is a UUID, so the table shows a shortened head with the full
 * value on hover / in the detail page. Truncating for display only — the value
 * that travels in links and requests is always the whole string.
 */
export function shortDeliveryId(id: string): string {
  return id.length > 13 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

export function webhookDeliveryColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<WebhookDelivery>[] {
  const dash = i18n.instant('webhooks.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('webhooks.deliveries.columns.id'),
      cell: (row) => shortDeliveryId(row.id),
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('webhooks.columns.tenant'),
      // The table renders the shared name+ID treatment from this resolver; the
      // muted `#id` is the fallback for a deleted or invisible tenant.
      referenceName: (row) => tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      // There is no single-webhook detail route to link to, so this stays text:
      // the destination URL (TenantWebhook has no name column — the URL is the
      // identity), with the muted `#id` as the canonical reference beside it.
      key: 'webhook_id',
      header: i18n.instant('webhooks.deliveries.columns.webhook'),
      cell: (row) => row.webhook_url ?? `#${row.webhook_id}`,
    },
    {
      key: 'event_type',
      header: i18n.instant('webhooks.deliveries.columns.eventType'),
      cell: (row) => webhookEventLabel(i18n, row.event_type),
    },
    { key: 'status', header: i18n.instant('webhooks.deliveries.columns.status') },
    {
      key: 'http_status_code',
      header: i18n.instant('webhooks.deliveries.columns.httpStatusCode'),
      align: 'end',
      cell: (row) => row.http_status_code ?? dash,
    },
    {
      key: 'attempt_count',
      header: i18n.instant('webhooks.deliveries.columns.attemptCount'),
      align: 'end',
      cell: (row) => row.attempt_count,
    },
    {
      // Tenant-side replays. Admin has no replay route; this column is the only
      // evidence an operator gets that a redelivery was already tried.
      key: 'manual_replay_count',
      header: i18n.instant('webhooks.deliveries.columns.manualReplayCount'),
      align: 'end',
      cell: (row) => row.manual_replay_count,
    },
    {
      key: 'next_retry_at',
      header: i18n.instant('webhooks.deliveries.columns.nextRetryAt'),
      cell: (row) =>
        row.next_retry_at
          ? formatBackendUtcDateTime(row.next_retry_at, locale, 'medium', dash)
          : dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('webhooks.deliveries.columns.createdAt'),
      cell: (row) =>
        row.created_at ? formatBackendUtcDateTime(row.created_at, locale, 'medium', dash) : dash,
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export interface WebhookDeliveryFilterSources {
  tenant: EntitySelectSource;
  events?: readonly string[];
}

/**
 * One control per `TenantWebhookDeliveryFilter` method.
 *
 * `tenantWebhookId` is a text input rather than an `entity` picker because
 * there is no webhook `list-dropdown` on this guard to populate one; the
 * registrations list links here with the id already applied.
 */
export function webhookDeliveryFilters(
  i18n: I18nService,
  sources: WebhookDeliveryFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = webhookDeliveryStatusLabels(i18n);

  return [
    {
      key: 'status',
      label: i18n.instant('webhooks.deliveries.filters.status'),
      // The enum case NAME round-trips: it is what the row carries and what the
      // filter accepts.
      options: WEBHOOK_DELIVERY_STATUSES.map((value) => ({
        label: statusLabels[value] ?? value,
        value,
      })),
    },
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('webhooks.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'text',
      key: 'tenantWebhookId',
      label: i18n.instant('webhooks.deliveries.filters.webhook'),
      placeholder: i18n.instant('webhooks.deliveries.filters.webhookPlaceholder'),
      dir: 'ltr',
    },
    sources.events?.length
      ? {
          key: 'eventType',
          label: i18n.instant('webhooks.deliveries.filters.eventType'),
          options: sources.events.map((event) => ({
            label: webhookEventLabel(i18n, event),
            value: event,
          })),
        }
      : {
          kind: 'text',
          key: 'eventType',
          label: i18n.instant('webhooks.deliveries.filters.eventType'),
          placeholder: i18n.instant('webhooks.deliveries.filters.eventTypePlaceholder'),
          dir: 'ltr',
        },
    {
      kind: 'text',
      key: 'deliveryId',
      label: i18n.instant('webhooks.deliveries.filters.deliveryId'),
      placeholder: i18n.instant('webhooks.deliveries.filters.deliveryIdPlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('webhooks.filters.dateRange'),
      placeholder: i18n.instant('webhooks.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
