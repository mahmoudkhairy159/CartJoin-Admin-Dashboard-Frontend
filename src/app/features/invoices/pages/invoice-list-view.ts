import { InvoiceStatus } from '@domain/enums/invoice-status';
import { Invoice } from '@domain/models/invoice.model';
import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { invoiceSeriesLabels, invoiceStatusLabels } from '../invoice-display.util';

export {
  invoiceSeriesLabels,
  invoiceStatusLabels,
  invoiceStatusVariant,
} from '../invoice-display.util';

export function invoiceColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
  currencyLookup: CurrencyLookup,
): readonly DataTableColumn<Invoice>[] {
  const dash = i18n.instant('invoices.emptyValue');
  const seriesLabels = invoiceSeriesLabels(i18n);

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'invoice' as const, id: row.id }),
      key: 'invoice_number',
      header: i18n.instant('invoices.columns.invoiceNumber'),
      // `invoice_number` is null while the invoice is a DRAFT (the number is
      // minted at issuance) — an empty cell is never honest, so the dash
      // renders here too (the list component's projected template shows the
      // same fallback; this covers the plain-text path).
      cell: (row) => row.invoice_number ?? dash,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('invoices.columns.tenant'),
      // Neither `BaseInvoiceResource` nor `InvoiceResource` embeds a tenant
      // object, so the cached session-wide lookup is the only name source.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      key: 'series',
      header: i18n.instant('invoices.columns.series'),
      cell: (row) => seriesLabels[row.series] ?? String(row.series ?? dash),
    },
    {
      // The admin list now eager-loads the buyer, so the payload's `user_name`
      // leads and the muted `#id` covers pre-refresh payloads; a buyer-less
      // invoice (checkout-originated rows) keeps the dash.
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'customer',
      header: i18n.instant('invoices.columns.customer'),
      referenceName: (row) => (row.user_id === null ? dash : (row.user_name ?? null)),
    },
    {
      key: 'status',
      header: i18n.instant('invoices.columns.status'),
    },
    {
      key: 'grand_total',
      header: i18n.instant('invoices.columns.grandTotal'),
      align: 'end',
      // DECIMAL string, rendered verbatim — never parsed to a number.
      cell: (row) => row.grand_total,
    },
    {
      // The admin list now eager-loads the currency, so the code leads
      // (currencies are quoted by code); the cached session-wide dropdown's
      // display name is the fallback, and the muted `#id` the last resort.
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('invoices.columns.currency'),
      referenceName: (row) =>
        row.currency_id === null
          ? dash
          : (row.currency_code ?? currencyLookup.nameFor(row.currency_id) ?? null),
    },
    {
      key: 'issued_at',
      header: i18n.instant('invoices.columns.issuedAt'),
      cell: (row) =>
        row.issued_at ? formatBackendUtcDateTime(row.issued_at, locale, 'medium', dash) : dash,
    },
    {
      // Informational only: `pdf_ready` reports that a PDF exists on the
      // tenant's storage, and the admin guard has **no** `/pdf` route, so this
      // is never a download control.
      key: 'pdf_ready',
      header: i18n.instant('invoices.columns.pdf'),
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

/**
 * Exactly two controls, and both absences below are load-bearing:
 *
 * - **No tenant filter (INV-OPEN-1).** `InvoiceFilter` implements no
 *   `tenantId()`, and `Admin\InvoiceController::index` forwards
 *   `$request->query()` wholesale, so a `tenantId` param would be silently
 *   dropped and quietly return the unfiltered cross-tenant invoice book. The
 *   list therefore always shows the all-tenants badge instead.
 * - **No search box value.** `InvoiceFilter` implements no `search()` either —
 *   there is not even an invoice-number lookup.
 *
 * `invoiceableType` *is* implemented server-side but is always `null` in the
 * data (`InvoiceService::issueForOrders` writes `null`), so a picker over an
 * empty value domain would be a dead control.
 */
export function invoiceFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
): readonly FilterDefinition[] {
  const statusLabels = invoiceStatusLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('invoices.filters.tenant'),
      source: tenantSource,
    },
    {
      key: 'status',
      label: i18n.instant('invoices.filters.status'),
      options: Object.values(InvoiceStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
    {
      kind: 'text',
      key: 'issuedAtRange',
      label: i18n.instant('invoices.filters.issuedAtRange'),
      placeholder: i18n.instant('invoices.filters.issuedAtRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
