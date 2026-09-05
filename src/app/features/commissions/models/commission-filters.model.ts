import {
  CommissionAdjustmentType,
  CommissionAdjustmentTypeValues,
} from '@domain/enums/commission-adjustment-type';
import {
  CommissionResolutionSource,
  CommissionResolutionSourceValues,
} from '@domain/enums/commission-resolution-source';
import { CommissionStatus, CommissionStatusValues } from '@domain/enums/commission-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Commission/App/Filters/OrderItemCommissionFilter.php:13-90` — the
 * complete set of filter methods, and therefore the complete set of legal keys.
 * `CommissionController::index` forwards `$request->query()` wholesale, so an
 * unknown key is silently ignored rather than rejected.
 *
 * `orderId`/`orderItemId` have no honest picker on this surface (no order
 * `list-dropdown`), so they stay relationship-scope-only keys: an order detail
 * page injects them through `RELATED_LIST_SCOPE`.
 */
export interface CommissionFilters {
  tenantId: number;
  orderId: number;
  orderItemId: number;
  vendorId: number;
  currencyId: number;
  status: CommissionStatus;
  resolutionSource: CommissionResolutionSource;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const COMMISSION_FILTER_SPEC: FilterSpec<CommissionFilters> = {
  tenantId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
  orderItemId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  // int-backed (CommissionStatus.php) — a URL always hands the value back as a
  // string, so the int parser is required or `?status=3` would drop off.
  status: intEnumQueryValue(CommissionStatusValues),
  // string-backed (CommissionResolutionSource.php).
  resolutionSource: enumQueryValue(CommissionResolutionSourceValues),
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type CommissionListQuery = ListQuery<CommissionFilters>;

/**
 * **Nothing is sortable.** `CommissionController::index` hardcodes
 * `orderByDesc('created_at')` and never reads `sortBy`/`sortDirection`, so
 * sending them would show a sorted header over unsorted data.
 */
export const COMMISSION_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * `per_page` is read explicitly (`(int) $request->get('per_page', 15)`), so a
 * page-size selector is honest. The ceiling stays modest on purpose:
 * `OrderItemCommissionResource` ships the full `resolution_trace` and
 * `base_components` JSON blobs on **every** row (Constraint 5), so a large page
 * is a large payload.
 */
export const COMMISSION_PAGE_SIZE = 15;
export const COMMISSION_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];

/**
 * `Modules/Commission/App/Filters/CommissionAdjustmentFilter.php:13-90`.
 *
 * `refundId` is omitted: it is set only by the clawback pipeline and there is no
 * refund picker feeding this screen. `actorId` is omitted for the same reason —
 * the actor is polymorphic, so an id alone cannot be picked safely. `actorType`
 * **is** exposed: the filter matches the column exactly, so the control must
 * send the full backslash-escaped FQCN (Constraint 10).
 */
export interface CommissionAdjustmentFilters {
  tenantId: number;
  vendorId: number;
  orderId: number;
  orderItemId: number;
  orderItemCommissionId: number;
  currencyId: number;
  type: CommissionAdjustmentType;
  actorType: string;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const COMMISSION_ADJUSTMENT_FILTER_SPEC: FilterSpec<CommissionAdjustmentFilters> = {
  tenantId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
  orderItemId: positiveIntegerQueryValue,
  orderItemCommissionId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  type: intEnumQueryValue(CommissionAdjustmentTypeValues),
  actorType: stringQueryValue,
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type CommissionAdjustmentListQuery = ListQuery<CommissionAdjustmentFilters>;

/** Same story as commissions: `orderByDesc('created_at')`, no sort params read. */
export const COMMISSION_ADJUSTMENT_SORTABLE_COLUMNS: readonly string[] = [];

export const COMMISSION_ADJUSTMENT_PAGE_SIZE = 15;
export const COMMISSION_ADJUSTMENT_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
