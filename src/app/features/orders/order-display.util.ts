import { I18nService } from '@core/i18n/i18n.service';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Lives at the feature root (not under `pages/`) so other features rendering
 * an order's state can depend on the Orders feature's public surface without
 * reaching into its page-internal files — mirrors
 * `refunds/refund-display.util.ts` and `payments/payment-display.util.ts`.
 *
 * The Invoices detail screen is the reason: spec `079-multi-vendor-checkout`
 * embeds a per-vendor `orders[]` breakdown in the invoice show response, and
 * those rows need the same chips the Orders list uses. Transcribing the maps
 * there would hand-write enum values, which CLAUDE.md rule 7 forbids.
 *
 * Chip label maps built from the **generated** enums. The resource also emits
 * `status_label`/`payment_status_label`/`shipping_status_label`, but those are
 * the PHP `label()` return values — translation *keys*, not copy — so they are
 * never rendered (CLAUDE.md "Generated code": real en/ar copy is owned here).
 */
export function orderStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [OrderStatus.PENDING]: i18n.instant('orders.status.pending'),
    [OrderStatus.CONFIRMED]: i18n.instant('orders.status.confirmed'),
    [OrderStatus.PROCESSING]: i18n.instant('orders.status.processing'),
    [OrderStatus.SHIPPED]: i18n.instant('orders.status.shipped'),
    [OrderStatus.DELIVERED]: i18n.instant('orders.status.delivered'),
    [OrderStatus.CANCELLED]: i18n.instant('orders.status.cancelled'),
    [OrderStatus.REFUND_REQUESTED]: i18n.instant('orders.status.refundRequested'),
    [OrderStatus.REFUNDED]: i18n.instant('orders.status.refunded'),
  };
}

export function orderPaymentStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [OrderPaymentStatus.PENDING]: i18n.instant('orders.paymentStatus.pending'),
    [OrderPaymentStatus.AWAITING_CONFIRMATION]: i18n.instant(
      'orders.paymentStatus.awaitingConfirmation',
    ),
    [OrderPaymentStatus.PENDING_APPROVAL]: i18n.instant('orders.paymentStatus.pendingApproval'),
    [OrderPaymentStatus.PAID]: i18n.instant('orders.paymentStatus.paid'),
    [OrderPaymentStatus.FAILED]: i18n.instant('orders.paymentStatus.failed'),
    [OrderPaymentStatus.REFUNDED]: i18n.instant('orders.paymentStatus.refunded'),
    [OrderPaymentStatus.PARTIAL_REFUND]: i18n.instant('orders.paymentStatus.partialRefund'),
  };
}

export function orderShippingStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [ShippingStatus.PENDING]: i18n.instant('orders.shippingStatus.pending'),
    [ShippingStatus.PROCESSING]: i18n.instant('orders.shippingStatus.processing'),
    [ShippingStatus.SHIPPED]: i18n.instant('orders.shippingStatus.shipped'),
    [ShippingStatus.DELIVERED]: i18n.instant('orders.shippingStatus.delivered'),
    [ShippingStatus.RETURNED]: i18n.instant('orders.shippingStatus.returned'),
  };
}

/**
 * `status-chip` derives its polarity from `0 | 1`, which never matches a
 * string-backed enum, so every lifecycle chip would render neutral. These pin
 * a distinct tone per stage so a list scan separates "waiting" from "on its
 * way" from "done": amber → cobalt → violet → sky → green for the happy path,
 * rose for cancelled, orange for the refund that still needs a decision, gray
 * once the money has gone back.
 */
export function orderStatusVariant(status: OrderStatus | null): StatusChipVariant {
  switch (status) {
    case OrderStatus.PENDING:
      return 'warning';
    case OrderStatus.CONFIRMED:
      return 'neutral';
    case OrderStatus.PROCESSING:
      return 'progress';
    case OrderStatus.SHIPPED:
      return 'info';
    case OrderStatus.DELIVERED:
      return 'success';
    case OrderStatus.CANCELLED:
      return 'danger';
    case OrderStatus.REFUND_REQUESTED:
      return 'caution';
    case OrderStatus.REFUNDED:
      return 'muted';
    default:
      return 'neutral';
  }
}

export function orderPaymentStatusVariant(status: OrderPaymentStatus | null): StatusChipVariant {
  switch (status) {
    case OrderPaymentStatus.PENDING:
      return 'warning';
    case OrderPaymentStatus.AWAITING_CONFIRMATION:
      return 'info';
    case OrderPaymentStatus.PENDING_APPROVAL:
      return 'progress';
    case OrderPaymentStatus.PAID:
      return 'success';
    case OrderPaymentStatus.FAILED:
      return 'danger';
    case OrderPaymentStatus.PARTIAL_REFUND:
      return 'caution';
    case OrderPaymentStatus.REFUNDED:
      return 'muted';
    default:
      return 'neutral';
  }
}

export function orderShippingStatusVariant(status: ShippingStatus | null): StatusChipVariant {
  switch (status) {
    case ShippingStatus.PENDING:
      return 'warning';
    case ShippingStatus.PROCESSING:
      return 'progress';
    case ShippingStatus.SHIPPED:
      return 'info';
    case ShippingStatus.DELIVERED:
      return 'success';
    case ShippingStatus.RETURNED:
      return 'caution';
    default:
      return 'neutral';
  }
}

