import { I18nService } from '@core/i18n/i18n.service';
import { AuditLog } from '@domain/models/audit-log.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { auditEventLabel, auditDescriptionText, auditTypeWithId } from '../audit-log-display.util';

export {
  auditEventLabel,
  auditDescriptionText,
  auditEventVariant,
  auditTypeDestination,
  auditTypeLabel,
  auditTypeWithId,
} from '../audit-log-display.util';

/**
 * Columns for the cross-tenant audit trail.
 *
 * The tenant column identifies the owner. The header sets the list scope.
 *
 * `subject` and `causer` never render their raw FQCN — both cells go through
 * `auditTypeWithId()` and link only when the basename maps to an implemented,
 * permitted detail route.
 */
export function auditLogColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<AuditLog>[] {
  const dash = i18n.instant('auditLogs.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'created_at',
      header: i18n.instant('auditLogs.columns.recordedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    {
      key: 'event',
      header: i18n.instant('auditLogs.columns.event'),
      cell: (row) => auditEventLabel(i18n, row.event),
    },
    {
      key: 'description',
      header: i18n.instant('auditLogs.columns.description'),
      cell: (row) => auditDescriptionText(i18n, row),
    },
    {
      key: 'subject',
      header: i18n.instant('auditLogs.columns.subject'),
      cell: (row) => auditTypeWithId(i18n, row.subject_type, row.subject_id),
    },
    {
      key: 'causer',
      header: i18n.instant('auditLogs.columns.causer'),
      cell: (row) => auditTypeWithId(i18n, row.causer_type, row.causer_id),
    },
    {
      key: 'log_name',
      header: i18n.instant('auditLogs.columns.logName'),
      cell: (row) => row.log_name?.trim() || dash,
    },
    {
      // `AuditLogResource` embeds no tenant object, so the cached session-wide
      // dropdown lookup is the only name source; a platform-level entry has a
      // null `tenant_id` and reads as "Platform".
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('auditLogs.columns.tenant'),
      cell: (row) => auditTenantLabel(i18n, tenantLookup, row),
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

/** "Platform" for a null `tenant_id`, the cached name otherwise, then `#id`. */
export function auditTenantLabel(
  i18n: I18nService,
  tenantLookup: TenantLookup,
  row: AuditLog,
): string {
  if (row.tenant_id === null || row.tenant_id === undefined) {
    return i18n.instant('auditLogs.platformScope');
  }
  return tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
}

/**
 * Event names and model types are open-ended strings. The workspace
 * header supplies the tenant independently of these local controls.
 */
export function auditLogFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      kind: 'text',
      key: 'event',
      label: i18n.instant('auditLogs.filters.event'),
      placeholder: i18n.instant('auditLogs.filters.eventPlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'subjectType',
      label: i18n.instant('auditLogs.filters.subjectType'),
      placeholder: i18n.instant('auditLogs.filters.typePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'subjectId',
      label: i18n.instant('auditLogs.filters.subjectId'),
      placeholder: i18n.instant('auditLogs.filters.idPlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'causerType',
      label: i18n.instant('auditLogs.filters.causerType'),
      placeholder: i18n.instant('auditLogs.filters.typePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'causerId',
      label: i18n.instant('auditLogs.filters.causerId'),
      placeholder: i18n.instant('auditLogs.filters.idPlaceholder'),
      dir: 'ltr',
    },
    {
      // `whereBetween('created_at', $dates)`; the query util splits the
      // `from,to` scalar into the `dateRange[0]`/`dateRange[1]` pair Laravel
      // needs (same treatment as Settlements and Payouts).
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('auditLogs.filters.dateRange'),
      placeholder: i18n.instant('auditLogs.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
