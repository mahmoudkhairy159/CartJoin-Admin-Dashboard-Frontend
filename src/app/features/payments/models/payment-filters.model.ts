import {
  PaymentPaymentStatus,
  PaymentPaymentStatusValues,
} from '@domain/enums/payment-payment-status';
import {
  PaymentGatewayProvider,
  PaymentGatewayProviderValues,
} from '@domain/enums/payment-gateway-provider';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Payment/App/Filters/PaymentFilter.php` — the complete set of
 * methods, and therefore the complete set of legal keys.
 * `Admin\PaymentController::index` forwards `$request->query()` wholesale
 * (there is no `indexFilters()` whitelist), so a key with no matching filter
 * method is **silently ignored** rather than rejected.
 *
 * `paymentIntentId` and `userId` are declared backend-side but have no honest
 * picker in this dashboard (no Payment `list-dropdown`, and payments carry no
 * direct user id — ownership runs through the order *or* the invoice), so
 * neither is exposed as a filter control; they stay relationship-scope-only
 * keys.
 *
 * `invoiceId` (`PaymentFilter::invoiceId()`, verified) is the same kind of key:
 * it backs the invoice detail page's Payments tab, where spec
 * `079-multi-vendor-checkout` puts the umbrella payment that covers every child
 * order of a checkout. It has no filter control of its own — invoices publish
 * no `list-dropdown` — and the rows it returns cannot name the invoice back
 * (PAY-OPEN-1: `PaymentResource` omits `invoice_id`), so the parent scope is
 * the only honest way to reach it.
 */
export interface PaymentFilters {
  tenantId: number;
  orderId: number;
  invoiceId: number;
  /** `PaymentFilter::userId()` — the paying customer (user detail → Payments tab). */
  userId: number;
  currencyId: number;
  status: PaymentPaymentStatus;
  provider: PaymentGatewayProvider;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const PAYMENT_FILTER_SPEC: FilterSpec<PaymentFilters> = {
  tenantId: positiveIntegerQueryValue,
  orderId: positiveIntegerQueryValue,
  invoiceId: positiveIntegerQueryValue,
  userId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  status: enumQueryValue(PaymentPaymentStatusValues),
  provider: enumQueryValue(PaymentGatewayProviderValues),
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type PaymentListQuery = ListQuery<PaymentFilters>;

/**
 * **Nothing is sortable.** `Admin\PaymentController::index` calls
 * `listPaymentsGlobal`, whose repository path applies `filter($filters)`
 * + `latest()` and never reads `sortBy`/`sortDirection`, so sending sort
 * params would show a sorted header over unsorted data.
 */
export const PAYMENT_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller reads `per_page` explicitly
 * (`(int) $request->get('per_page', 15)`), so — unlike Orders — a page-size
 * selector is honest here. 15 remains the default.
 */
export const PAYMENT_PAGE_SIZE = 15;
export const PAYMENT_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
