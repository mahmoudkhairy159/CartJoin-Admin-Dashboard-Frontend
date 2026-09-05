import { ReturnRefundMethod, ReturnRefundMethodValues } from '@domain/enums/return-refund-method';
import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/OrderReturn/App/Filters/ReturnRequestFilter.php` — the complete set
 * of methods, and therefore the complete set of legal keys.
 * `Admin\OrderReturnController::index` forwards `$request->query()` wholesale
 * (no `indexFilters()` whitelist), so an unimplemented key (e.g. `vendorId` —
 * it does not exist here) is **silently ignored**, not rejected.
 *
 * `status` and `refundMethod` are **int-backed** enums on the wire.
 *
 * `orderId`/`userId` have no honest picker on this screen (no per-row lookup
 * exists) — they remain relationship-scope-only keys that an order/user
 * detail page injects through `RELATED_LIST_SCOPE`.
 */
export interface ReturnFilters {
  tenantId: number;
  orderId: number;
  userId: number;
  status: ReturnStatus;
  refundMethod: ReturnRefundMethod;
  dateRange: readonly [string, string];
}

export const RETURN_FILTER_SPEC: FilterSpec<ReturnFilters> = {
  tenantId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
  userId: positiveIntegerQueryValue,
  // Shared `intEnumQueryValue` (list-query): a URL hands every value back as a
  // string, so the int-backed enum must be coerced before the membership test.
  status: intEnumQueryValue(ReturnStatusValues),
  refundMethod: intEnumQueryValue(ReturnRefundMethodValues),
  dateRange: twoElementRangeQueryValue,
};

export type ReturnListQuery = ListQuery<ReturnFilters>;

/**
 * **Nothing is sortable.** The repository path is
 * `ReturnRequest::filter($filters)->latest()->paginate($perPage)` and never
 * reads `sortBy`/`sortDirection`.
 */
export const RETURN_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `per_page` explicitly
 * (`(int) $request->get('per_page', 15)`) but applies **no max/min clamp**
 * (Constraint 4) — the page-size selector is honest but must stay a fixed
 * allow-list; never forward a user-typed value.
 */
export const RETURN_PAGE_SIZE = 15;
export const RETURN_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
