import { I18nService } from '@core/i18n/i18n.service';
import { webhookEventLabel } from '../webhook-event-label.pipe';
import { TenantWebhook } from '@domain/models/webhook.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';

export { webhookStateLabels, webhookStateVariant, webhookStates } from '../webhook-display.util';

/**
 * Columns for the cross-tenant registrations table.
 *
 * `state`, `events` and `actions` are rendered by projected cell templates —
 * the first two are multi-chip, the last is a button group — so their `cell`
 * is intentionally absent. Every other column keeps a `cell` so the mobile
 * stacked-card fallback (`.tagus-table-cards`) renders the same text.
 */
export function webhookColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<TenantWebhook>[] {
  const dash = i18n.instant('webhooks.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('webhooks.columns.tenant'),
      // `AdminWebhookResource` emits `tenant_id` only — it never embeds the
      // eager-loaded tenant object — so the cached session lookup is the only
      // name source.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'url',
      header: i18n.instant('webhooks.columns.url'),
      cell: (row) => row.url,
    },
    {
      key: 'events',
      header: i18n.instant('webhooks.columns.events'),
      // Free string array with no enum class; the cell template chips them and
      // tolerates any value the tenant registered.
      cell: (row) => (row.events.length ? row.events.join(', ') : dash),
    },
    { key: 'state', header: i18n.instant('webhooks.columns.state') },
    {
      key: 'consecutive_failures',
      header: i18n.instant('webhooks.columns.consecutiveFailures'),
      align: 'end',
      cell: (row) => row.consecutive_failures,
    },
    {
      key: 'last_status_code',
      header: i18n.instant('webhooks.columns.lastStatusCode'),
      align: 'end',
      cell: (row) => row.last_status_code ?? dash,
    },
    {
      key: 'last_triggered_at',
      header: i18n.instant('webhooks.columns.lastTriggeredAt'),
      cell: (row) =>
        row.last_triggered_at
          ? formatBackendUtcDateTime(row.last_triggered_at, locale, 'medium', dash)
          : dash,
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export interface WebhookFilterSources {
  tenant: EntitySelectSource;
  events?: readonly string[];
}

/**
 * Every control here maps 1:1 to a `TenantWebhookFilter` method.
 *
 * `event` and `dateRange` are text inputs rather than pickers: the event names
 * are a free string array with no enum class to enumerate, and there is no date
 * component in this design system's filter bar — the same `from,to` convention
 * Payments and Orders already use.
 */
export function webhookFilters(
  i18n: I18nService,
  sources: WebhookFilterSources,
): readonly FilterDefinition[] {
  const yes = i18n.instant('webhooks.filters.yes');
  const no = i18n.instant('webhooks.filters.no');

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('webhooks.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'isActive',
      label: i18n.instant('webhooks.filters.isActive'),
      options: [
        { label: yes, value: 1 },
        { label: no, value: 0 },
      ],
    },
    {
      key: 'blocked',
      label: i18n.instant('webhooks.filters.blocked'),
      options: [
        { label: yes, value: 1 },
        { label: no, value: 0 },
      ],
    },
    {
      key: 'disabled',
      label: i18n.instant('webhooks.filters.disabled'),
      options: [
        { label: yes, value: 1 },
        { label: no, value: 0 },
      ],
    },
    sources.events?.length
      ? {
          key: 'event',
          label: i18n.instant('webhooks.filters.event'),
          options: sources.events.map((event) => ({
            label: webhookEventLabel(i18n, event),
            value: event,
          })),
        }
      : {
          kind: 'text',
          key: 'event',
          label: i18n.instant('webhooks.filters.event'),
          placeholder: i18n.instant('webhooks.filters.eventPlaceholder'),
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
