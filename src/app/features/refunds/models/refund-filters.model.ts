import { RefundStatus, RefundStatusValues } from '@domain/enums/refund-status';
import { RefundDestination } from '@domain/enums/refund-destination';
import {
  FilterSpec,
  ListQuery,
  QueryValueParser,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Refund/App/Filters/RefundFilter.php` — the complete set of methods,
 * and therefore the complete set of legal keys.
 * `Admin\RefundController::index` forwards `$request->query()` wholesale, so a
 * key with no matching filter method is **silently ignored**.
 *
 * `status` is an **int-backed** enum on the wire (`RefundStatus` casts to
 * tinyint) — the filter casts `(int) $status` backend-side.
 */
export interface RefundFilters {
  tenantId: number;
  orderId: number;
  paymentId: number;
  status: RefundStatus;
}

export const REFUND_FILTER_SPEC: FilterSpec<RefundFilters> = {
  tenantId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
  paymentId: positiveIntegerQueryValue,
  status: intEnumQueryValue(RefundStatusValues),
};

function intEnumQueryValue<T extends number>(values: readonly T[]): QueryValueParser<T> {
  return (raw) => {
    const n = typeof raw === 'string' ? Number(raw) : raw;
    return (values as readonly unknown[]).includes(n) ? (n as T) : undefined;
  };
}

export type RefundListQuery = ListQuery<RefundFilters>;

/**
 * **Nothing is sortable.** `Admin\RefundController::index` calls `listGlobal`,
 * whose repository path applies `filter()` + `latest()` and never reads
 * `sortBy`/`sortDirection`.
 */
export const REFUND_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `per_page` explicitly
 * (`(int) $request->get('per_page', 15)`), so a page-size selector is honest.
 */
export const REFUND_PAGE_SIZE = 15;
export const REFUND_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
