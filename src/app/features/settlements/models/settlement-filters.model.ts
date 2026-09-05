import { SettlementStatus, SettlementStatusValues } from '@domain/enums/settlement-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/SettlementPayout/App/Filters/SettlementFilter.php` — the complete
 * set of filter methods, and therefore the complete set of legal keys.
 * `Admin\SettlementController::index` forwards `$request->query()` wholesale
 * into `Settlement::filter()`, so an unknown key is silently ignored rather
 * than rejected; only declare what the filter class implements.
 */
export interface SettlementFilters {
  tenantId: number;
  vendorId: number;
  currencyId: number;
  status: SettlementStatus;
  settlementNumber: string;
  /** `period_start >= periodFrom` — a date, not a range endpoint pair. */
  periodFrom: string;
  /** `period_end <= periodTo`. */
  periodTo: string;
  dateRange: readonly [string, string];
}

export const SETTLEMENT_FILTER_SPEC: FilterSpec<SettlementFilters> = {
  tenantId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  // C3: `SettlementStatus` is int-backed, and a URL hands the value back as a
  // string — the int parser is what keeps `?status=3` surviving a reload.
  status: intEnumQueryValue(SettlementStatusValues),
  settlementNumber: stringQueryValue,
  periodFrom: stringQueryValue,
  periodTo: stringQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SettlementListQuery = ListQuery<SettlementFilters>;

/**
 * **Nothing is sortable.** `SettlementRepository::listAll()` applies
 * `filter($filters)->with($with)->orderByDesc('period_end')->paginate()` and
 * never reads `sortBy`/`sortDirection`, so a sortable header would sit over
 * server-fixed ordering.
 */
export const SETTLEMENT_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * `Admin\SettlementController::index` reads `(int) $request->get('per_page', 15)`
 * explicitly and applies no cap, so a page-size selector is honest here.
 */
export const SETTLEMENT_PAGE_SIZE = 15;
export const SETTLEMENT_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
