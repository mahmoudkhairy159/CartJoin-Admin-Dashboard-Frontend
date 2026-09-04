import { RefundStatus } from '@domain/enums/refund-status';
import { Refund } from '@domain/models/refund.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { refundDestinationLabels, refundStatusLabels } from '../refund-display.util';

export {
  refundDestinationLabels,
  refundStatusLabels,
  refundStatusVariant,
} from '../refund-display.util';

/**
 * `RefundRepository::listGlobal()` eager-loads `currency:id,code,symbol` and
 * `RefundResource` emits it via `whenLoaded`, so **list** rows carry the
 * currency **code** (the projection is narrower than Order/Payment — there is
 * deliberately no `name`). `findGlobal()` loads only `items` + `statusHistory`,
 * so a **detail** row has no embed and keeps `CurrencyLookup` as its only
 * source.
 *
 * Order of preference here: embedded `code` → cached session-wide dropdown name
 * → raw id.
 */
export function refundCurrencyLabel(refund: Refund, currencyLookup: CurrencyLookup): string {
  return (
    refund.currency?.code?.trim() ||
    currencyLookup.nameFor(refund.currency_id) ||
    `#${refund.currency_id}`
  );
}

export function refundColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
  currencyLookup: CurrencyLookup,
): readonly DataTableColumn<Refund>[] {
  const dash = i18n.instant('refunds.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('refunds.columns.orderNumber'),
      cell: (row) => `#${row.order_id}`,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('refunds.columns.tenant'),
      // `RefundResource` never embeds a tenant object, so the cached
      // session-wide lookup is the only name source.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'amount',
      header: i18n.instant('refunds.columns.amount'),
      align: 'end',
      // DECIMAL string, rendered verbatim — never parsed to a number.
      cell: (row) => row.amount,
    },
    {
      key: 'status',
      header: i18n.instant('refunds.columns.status'),
    },
    {
      key: 'destination',
      header: i18n.instant('refunds.columns.destination'),
      cell: (row) => refundDestinationLabels(i18n)[row.destination] ?? String(row.destination ?? dash),
    },
    {
      // The list endpoint embeds `currency:id,code,symbol`, so the code is
      // authoritative for every id in the result set; the cached session-wide
      // dropdown lookup only fills in for a row the API left unloaded.
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('refunds.columns.currency'),
      cell: (row) => refundCurrencyLabel(row, currencyLookup),
    },
    {
      key: 'reason',
      header: i18n.instant('refunds.columns.reason'),
      cell: (row) => row.reason ?? dash,
    },
    {
      key: 'settled_at',
      header: i18n.instant('refunds.columns.settledAt'),
      cell: (row) =>
        row.settled_at ? formatBackendUtcDateTime(row.settled_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

export interface RefundFilterSources {
  tenant: EntitySelectSource;
}

/**
 * `orderId`/`paymentId` are intentionally missing from the filter bar: the
 * backend implements both, but neither has an honest picker here. They remain
 * relationship-scope-only keys — order/payment detail pages inject them via
 * `RELATED_LIST_SCOPE`.
 */
export function refundFilters(
  i18n: I18nService,
  sources: RefundFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = refundStatusLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('refunds.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'status',
      label: i18n.instant('refunds.filters.status'),
      options: Object.values(RefundStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
  ];
}
