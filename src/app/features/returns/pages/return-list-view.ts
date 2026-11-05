import { ReturnStatus } from '@domain/enums/return-status';
import { ReturnRefundMethod } from '@domain/enums/return-refund-method';
import { ReturnRequest } from '@domain/models/return.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { returnRefundMethodLabels, returnStatusLabels } from '../return-display.util';

export {
  returnRefundMethodLabels,
  returnStatusLabels,
  returnStatusVariant,
} from '../return-display.util';

/**
 * `ReturnRequestRepository::listGlobal()` still eager-loads no `items`,
 * `shipments` or `status_history` (Constraint 1) — but it now carries the
 * `tenant` and `order` summary embeds the show payload always had, so both
 * reference columns resolve a readable name from the payload first. The cached
 * session-wide `<app-tenant-select>` dropdown stays as the tenant fallback, and
 * the shared muted `#id` covers an elided relation.
 */
export function returnColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<ReturnRequest>[] {
  const dash = i18n.instant('returns.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'return_number',
      header: i18n.instant('returns.columns.returnNumber'),
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('returns.columns.tenant'),
      // The list now embeds the tenant, so the payload name leads; the cached
      // session-wide lookup covers pre-refresh payloads and elided relations.
      referenceName: (row) => row.tenant?.name ?? tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('returns.columns.order'),
      // The list now embeds the order summary, so `order_number` leads; the
      // table's muted `#id` is the fallback when the relation is elided.
      referenceName: (row) => row.order?.order_number ?? null,
    },
    {
      key: 'status',
      header: i18n.instant('returns.columns.status'),
    },
    {
      key: 'refund_method',
      header: i18n.instant('returns.columns.refundMethod'),
      cell: (row) =>
        row.refund_method !== null && row.refund_method !== undefined
          ? (returnRefundMethodLabels(i18n)[row.refund_method] ?? String(row.refund_method))
          : dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('returns.columns.createdAt'),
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

export interface ReturnFilterSources {
  tenant: EntitySelectSource;
}

/**
 * `orderId`/`userId` are intentionally missing from the filter bar: the
 * backend implements both, but neither has an honest picker here. They stay
 * relationship-scope-only keys — order/user detail pages inject them via
 * `RELATED_LIST_SCOPE`. There is deliberately **no** `vendorId` filter — it
 * does not exist on this admin surface (Constraint 3).
 */
export function returnFilters(
  i18n: I18nService,
  sources: ReturnFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = returnStatusLabels(i18n);
  const refundMethodLabels = returnRefundMethodLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('returns.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'status',
      label: i18n.instant('returns.filters.status'),
      options: Object.values(ReturnStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'refundMethod',
      label: i18n.instant('returns.filters.refundMethod'),
      options: Object.values(ReturnRefundMethod).map((value) => ({
        label: refundMethodLabels[value] ?? String(value),
        value,
      })),
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('returns.filters.dateRange'),
      placeholder: i18n.instant('returns.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
