import { I18nService } from '@core/i18n/i18n.service';
import { LoyaltyRiskAlertStatusValues } from '@domain/enums/loyalty-risk-alert-status';
import { LoyaltyRiskAlert } from '@domain/models/loyalty.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  loyaltyRiskAlertSeverityLabel,
  loyaltyRiskAlertSeverityLabels,
  loyaltyRiskAlertStatusLabels,
  loyaltyRiskAlertTypeLabel,
  loyaltyRiskAlertTypeLabels,
} from '../loyalty-display.util';

/**
 * Columns for the risk-alert queue.
 *
 * **Every column is enumerated by hand from the migration.** The rows are raw
 * Eloquent models with no Resource in between (Constraint 8), so the payload is
 * the `loyalty_risk_alerts` table itself — which means a column added upstream
 * would appear in the response automatically. Building the table by
 * `Object.keys()`-ing a row would surface that unreviewed, in an unpredictable
 * order, including columns this surface has no business showing.
 *
 * `assigned_*`, `resolver_*` and `resolution_note` are omitted: no admin route
 * assigns or resolves an alert, so they are always `null` here. They are shown
 * in the detail panel instead, where their emptiness is informative rather than
 * four dead columns.
 */
export function loyaltyRiskAlertColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<LoyaltyRiskAlert>[] {
  const dash = i18n.instant('loyalty.emptyValue');
  const typeLabels = loyaltyRiskAlertTypeLabels(i18n);
  const severityLabels = loyaltyRiskAlertSeverityLabels(i18n);

  return [
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('loyalty.riskAlerts.columns.tenant'),
      // The table renders the shared name+ID treatment from this resolver:
      // `platformRiskAlerts()` now attaches `tenant_name` (display-only), and
      // the cached session-wide lookup covers rows enriched before that
      // attribute existed. The muted `#id` is the last fallback.
      referenceName: (row) => row.tenant_name ?? tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      key: 'public_id',
      header: i18n.instant('loyalty.riskAlerts.columns.reference'),
      // A uuid that is clearly meant as an external identifier — but there is
      // no show route, so it is displayed, never linked.
      cell: (row) => row.public_id ?? `#${row.id}`,
    },
    {
      key: 'loyalty_account_id',
      header: i18n.instant('loyalty.riskAlerts.columns.account'),
      align: 'start',
      // Loyalty accounts have no admin detail route, so this stays plain text.
      cell: (row) => (row.loyalty_account_id ? `#${row.loyalty_account_id}` : dash),
    },
    {
      key: 'type',
      header: i18n.instant('loyalty.riskAlerts.columns.type'),
      cell: (row) => loyaltyRiskAlertTypeLabel(row.type, typeLabels, dash),
    },
    { key: 'points', header: i18n.instant('loyalty.riskAlerts.columns.points'), align: 'end' },
    { key: 'drift', header: i18n.instant('loyalty.riskAlerts.columns.drift'), align: 'end' },
    {
      key: 'severity',
      header: i18n.instant('loyalty.riskAlerts.columns.severity'),
      cell: (row) => loyaltyRiskAlertSeverityLabel(row.severity, severityLabels, dash),
    },
    {
      key: 'status',
      header: i18n.instant('loyalty.riskAlerts.columns.status'),
    },
    {
      key: 'created_at',
      header: i18n.instant('loyalty.riskAlerts.columns.createdAt'),
      cell: (row) =>
        row.created_at ? formatBackendUtcDateTime(row.created_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

/**
 * **Two filters, and only two.** `platformRiskAlerts()` reads `tenant_id` and
 * `status` and nothing else; `type`, `severity`, `loyalty_account_id`, any date
 * range and any free text are not implemented and would be silently dropped
 * (Constraint 7). Offering them would produce a control that appears to work
 * and does nothing.
 *
 * `search` is likewise absent — `app-filter-bar`'s search box is not rendered
 * because the endpoint has no search clause.
 */
export function loyaltyRiskAlertFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
): readonly FilterDefinition[] {
  const statusLabels = loyaltyRiskAlertStatusLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('loyalty.riskAlerts.filters.tenant'),
      source: tenantSource,
    },
    {
      key: 'status',
      label: i18n.instant('loyalty.riskAlerts.filters.status'),
      options: LoyaltyRiskAlertStatusValues.map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
  ];
}
