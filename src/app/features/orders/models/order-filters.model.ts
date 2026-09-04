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
  status: orderStatusQueryValue,
  paymentStatus: orderPaymentStatusQueryValue,
  shippingStatus: orderShippingStatusQueryValue,
  amountRange: twoElementRangeQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type OrderListQuery = ListQuery<OrderFilters>;

/**
 * **Nothing is sortable.** `Admin\OrderController::index` calls
 * `getAll(filters:, with:)` and never forwards `sortBy`/`sortDirection`, so
 * `BaseService::getAll` always falls through to the repository's default
 * ordering. Sending sort params would show a sorted header over unsorted data.
 */
export const ORDER_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * The controller also never forwards `per_page`, so `BaseService::getAll`'s
 * default of 15 is the *only* page size the server will honour. The pager
 * offers this single option instead of a selector whose other values do
 * nothing.
 */
export const ORDER_PAGE_SIZE = 15;
