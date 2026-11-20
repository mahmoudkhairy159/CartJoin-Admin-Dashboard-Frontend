import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import { SHIPMENT_SORTABLE_COLUMNS, ShipmentListQuery } from '../models/shipment-filters.model';

/** Only forwards a sort whose field is in `BaseController`'s default allowlist. */
function shipmentSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(SHIPMENT_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * Only the keys that survive `ShipmentController`'s inherited
 * `indexFilters()` whitelist, plus `page`/`per_page` (default 10) and the
 * honoured `sortBy`/`sortDirection`.
 */
export function shipmentListParams(query: ShipmentListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 10,
    search: query.search,
    tenantId: query.tenantId,
    status: query.status,
    attentionOnly: query.attentionOnly,
    orderId: query.orderId,
    vendorId: query.vendorId,
    ...shipmentSortParams(query.sort),
  };
}
