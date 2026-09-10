import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Invoice/App/Filters/InvoiceFilter.php` — four methods, and
 * therefore the complete set of legal keys.
 * `Admin\InvoiceController::index` forwards `$request->query()` wholesale
 * (there is no `indexFilters()` whitelist), so a key with no matching filter
 * method is **silently ignored** rather than rejected; sending an invented one
 * would quietly return the unfiltered cross-tenant invoice book.
 *
 * `tenantId` landed with the 2026-09-10 design-audit backend pass (closes
 * INV-OPEN-1): `InvoiceFilter::tenantId()` narrows on `invoices.tenant_id`, so
 * this list carries the same owning-tenant filter and Tenant → Invoices
 * related tab as every other cross-tenant oversight list (plan §5.2).
 *
 * `invoiceableType` *is* implemented but is deliberately not exposed as a
 * control: `invoices.invoiceable_type` is written as `null` by the only issuer
 * (`InvoiceService::issueForOrders`), and the create migration keeps the morph
 * columns "only for a future non-Order invoiceable". A picker over an empty
 * value domain would be a dead control, so the key stays declared here for the
 * day a second invoiceable lands.
 */
export interface InvoiceFilters {
  tenantId: number;
  status: InvoiceStatus;
  invoiceableType: string;
  issuedAtRange: readonly [string, string];
}

export const INVOICE_FILTER_SPEC: FilterSpec<InvoiceFilters> = {
  tenantId: positiveIntegerQueryValue,
  status: intEnumQueryValue(InvoiceStatusValues),
  invoiceableType: stringQueryValue,
  issuedAtRange: twoElementRangeQueryValue,
};

export type InvoiceListQuery = ListQuery<InvoiceFilters>;

/**
 * **Nothing is sortable.** `InvoiceRepository::listGlobal` applies
 * `filter($filters)` + `latest()` and never reads `sortBy`/`sortDirection`, so
 * sending sort params would show a sorted header over unsorted data.
 */
export const INVOICE_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `per_page` explicitly
 * (`(int) $request->get('per_page', 15)`), so — unlike Orders — a page-size
 * selector is honest here. 15 remains the default.
 */
export const INVOICE_PAGE_SIZE = 15;
export const INVOICE_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
