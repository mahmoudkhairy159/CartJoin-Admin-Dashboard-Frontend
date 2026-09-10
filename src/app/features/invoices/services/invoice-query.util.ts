import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { InvoiceListQuery } from '../models/invoice-filters.model';

/**
 * Only the keys `InvoiceFilter` implements, plus `page` and the `per_page` the
 * admin controller actually honours — it reads
 * `(int) $request->get('per_page', 15)` explicitly.
 *
 * `search` matches invoice_number/series/idempotency_key plus related
 * user/tenant/order lookups (`InvoiceFilter::search()`).
 *
 * `sortBy` and `sortDirection` are deliberately absent: the repository
 * applies `filter()` + `latest()` and never reads them, so putting them on
 * the wire would advertise control the endpoint does not offer. `tenantId`
 * is forwarded since `InvoiceFilter::tenantId()` landed (INV-OPEN-1 closed).
 */
export function invoiceListParams(query: InvoiceListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 15,
    search: query.search,
    tenantId: query.tenantId,
    status: query.status,
    invoiceableType: query.invoiceableType,
    ...rangeQueryParams('issuedAtRange', query.issuedAtRange),
  };
}
