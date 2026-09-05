import { PayoutStatus, PayoutStatusValues } from '@domain/enums/payout-status';
import {
  FilterSpec,
  ListQuery,
  QueryValueParser,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  stringQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `PayoutFilter::paidMissingEvidence()` takes no argument — its presence is the
 * whole filter. EloquentFilter skips a method whose value is empty, so the flag
 * is carried as the scalar `1` and parsed back to `1`; anything else clears it.
 */
export const presenceFlagQueryValue: QueryValueParser<1> = (raw: unknown) =>
  raw === 1 || raw === '1' || raw === true ? 1 : undefined;

/**
 * `Modules/SettlementPayout/App/Filters/PayoutFilter.php` — every method it
 * implements. Two of them are reconciliation *audit queries* rather than
 * ordinary narrowing filters:
 *
 * - `staleProcessing` (int hours) — `status = PROCESSING` and
 *   `processing_at <= now() - N hours`.
 * - `paidMissingEvidence` (no argument) — `status = PAID` and
 *   `transfer_reference IS NULL`.
 *
 * Both are surfaced as one-click toolbar presets, not as free-text fields
 * buried in the filter popover (settlements.md "Filters").
 */
export interface PayoutFilters {
  tenantId: number;
  vendorId: number;
  settlementId: number;
  currencyId: number;
  status: PayoutStatus;
  payoutNumber: string;
  transferReference: string;
  staleProcessing: number;
  paidMissingEvidence: 1;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const PAYOUT_FILTER_SPEC: FilterSpec<PayoutFilters> = {
  tenantId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  settlementId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  status: intEnumQueryValue(PayoutStatusValues),
  payoutNumber: stringQueryValue,
  transferReference: stringQueryValue,
  staleProcessing: positiveIntegerQueryValue,
  paidMissingEvidence: presenceFlagQueryValue,
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type PayoutListQuery = ListQuery<PayoutFilters>;

/** Default threshold for the "stuck in processing" preset, in hours. */
export const PAYOUT_STALE_PROCESSING_HOURS = 24;

/**
 * **Nothing is sortable.** `PayoutRepository::listAll()` is
 * `filter()->with()->orderByDesc('created_at')->paginate()`.
 */
export const PAYOUT_SORTABLE_COLUMNS: readonly string[] = [];

/** `Admin\PayoutController::index` reads `per_page` explicitly; default 15. */
export const PAYOUT_PAGE_SIZE = 15;
export const PAYOUT_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
