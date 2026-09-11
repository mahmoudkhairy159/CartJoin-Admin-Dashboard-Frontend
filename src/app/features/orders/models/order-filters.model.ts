import { OrderStatus, OrderStatusValues } from '@domain/enums/order-status';
import { OrderPaymentStatus, OrderPaymentStatusValues } from '@domain/enums/order-payment-status';
import { ShippingStatus, ShippingStatusValues } from '@domain/enums/shipping-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `Modules/Order/App/Filters/OrderFilter.php` — the complete set of methods,
 * and therefore the complete set of legal keys. `Admin\OrderController::index`
 * forwards `$request->query()` wholesale (there is no `indexFilters()`
 * whitelist), so a key with no matching filter method is **silently ignored**
 * rather than rejected; sending an invented one would quietly return the
 * unfiltered order book.
 *
 * `couponId` is declared but has no filter control: the Coupon module exposes
 * no `list-dropdown`, so it exists purely as the immutable scope a coupon
 * detail page injects through `RELATED_LIST_SCOPE`.
 *
 * **There is deliberately no `invoiceId` key.** Spec `079-multi-vendor-checkout`
 * added `orders.invoice_id` (an umbrella invoice owns 1..N orders) and
 * `OrderResource` now emits it, but `Modules/Order/App/Filters/OrderFilter.php`
 * implements **no** `invoiceId()` method — verified against the file, which
 * declares only search/status/paymentStatus/shippingStatus/tenantId/userId/
 * currencyId/couponId/vendorId/amountRange/dateRange. Because the controller
 * forwards `$request->query()` wholesale, sending `invoiceId` would be silently
 * ignored and return the **unfiltered** order book rather than an error.
 *
 * That absence is why an invoice detail page renders the complete `orders[]`
 * collection embedded in its own show response instead of a server-paged
 * related Orders tab (see `features/relationships/related-detail-tabs.ts`,
 * `case 'invoice'`). Add this key only once the backend ships the filter
 * method.
 */
export interface OrderFilters {
  tenantId: number;
  userId: number;
  vendorId: number;
  currencyId: number;
  couponId: number;
  /** `OrderFilter::productId()` — orders carrying a line of this product (added 2026-09-11). */
  productId: number;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  shippingStatus: ShippingStatus;
  amountRange: readonly [string, string];
  dateRange: readonly [string, string];
}

export const orderStatusQueryValue = enumQueryValue(OrderStatusValues);
export const orderPaymentStatusQueryValue = enumQueryValue(OrderPaymentStatusValues);
export const orderShippingStatusQueryValue = enumQueryValue(ShippingStatusValues);

export const ORDER_FILTER_SPEC: FilterSpec<OrderFilters> = {
  tenantId: positiveIntegerQueryValue,
  userId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  currencyId: positiveIntegerQueryValue,
  couponId: positiveIntegerQueryValue,
  productId: positiveIntegerQueryValue,
  status: orderStatusQueryValue,
  paymentStatus: orderPaymentStatusQueryValue,
  shippingStatus: orderShippingStatusQueryValue,
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type OrderListQuery = ListQuery<OrderFilters>;

/**
 * `Admin\OrderController::index` forwards `sortBy`/`sortDirection` to
 * `BaseService::getAll` since the 2026-09-10 backend pass (ORDER-OPEN-3);
 * `CustomBaseRepository::applySorting()` accepts any plain column identifier
 * and adds the stable id tiebreaker. These are the columns the list renders.
 */
export const ORDER_SORTABLE_COLUMNS: readonly string[] = [
  'id',
  'order_number',
  'grand_total',
  'placed_at',
  'created_at',
];

/** `per_page` is forwarded too (`(int) $request->query('per_page', 15)`). */
export const ORDER_PAGE_SIZE = 15;
export const ORDER_PAGE_SIZE_OPTIONS: readonly number[] = [15, 25, 50];
