import { I18nService } from '@core/i18n/i18n.service';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Order } from '@domain/models/order.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';

/**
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
 * it: terminal-good is green, terminal-bad is pink, in-flight stays neutral.
 */
export function orderStatusVariant(status: OrderStatus | null): StatusChipVariant {
  switch (status) {
    case OrderStatus.DELIVERED:
      return 'success';
    case OrderStatus.CANCELLED:
    case OrderStatus.REFUNDED:
    case OrderStatus.REFUND_REQUESTED:
      return 'danger';
    default:
      return 'neutral';
  }
}

export function orderPaymentStatusVariant(status: OrderPaymentStatus | null): StatusChipVariant {
  switch (status) {
    case OrderPaymentStatus.PAID:
      return 'success';
    case OrderPaymentStatus.FAILED:
    case OrderPaymentStatus.REFUNDED:
    case OrderPaymentStatus.PARTIAL_REFUND:
      return 'danger';
    default:
      return 'neutral';
  }
}

export function orderShippingStatusVariant(status: ShippingStatus | null): StatusChipVariant {
  switch (status) {
    case ShippingStatus.DELIVERED:
      return 'success';
    case ShippingStatus.RETURNED:
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Sum of the item quantities the list row carries; `null` when unloaded. */
export function orderItemCount(order: Order): number | null {
  return order.items ? order.items.reduce((total, item) => total + (item.quantity ?? 0), 0) : null;
}

export function orderColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
  currencyLookup: CurrencyLookup,
): readonly DataTableColumn<Order>[] {
  const dash = i18n.instant('orders.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'order' as const, id: row.id }),
      key: 'order_number',
      header: i18n.instant('orders.columns.orderNumber'),
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('orders.columns.tenant'),
      // `OrderResource` never embeds a tenant object (unlike coupons), so the
      // cached session-wide lookup is the only name source.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    {
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'customer',
      header: i18n.instant('orders.columns.customer'),
      cell: (row) => row.user?.name ?? (row.user_id ? `#${row.user_id}` : dash),
    },
    { key: 'status', header: i18n.instant('orders.columns.status') },
    { key: 'payment_status', header: i18n.instant('orders.columns.paymentStatus') },
    { key: 'shipping_status', header: i18n.instant('orders.columns.shippingStatus') },
    {
      key: 'items',
      header: i18n.instant('orders.columns.items'),
      align: 'end',
      cell: (row) => orderItemCount(row) ?? dash,
    },
    { key: 'grand_total', header: i18n.instant('orders.columns.grandTotal'), align: 'end' },
    {
      // The list is cross-tenant, so a bare total is ambiguous; the resource
      // emits only `currency_id`, resolved through the cached dropdown.
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('orders.columns.currency'),
      cell: (row) =>
        currencyLookup.nameFor(row.currency_id) ?? (row.currency_id ? `#${row.currency_id}` : dash),
    },
    {
      key: 'placed_at',
      header: i18n.instant('orders.columns.placedAt'),
      cell: (row) =>
        row.placed_at ? formatBackendUtcDateTime(row.placed_at, locale, 'medium', dash) : dash,
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export interface OrderFilterSources {
  tenant: EntitySelectSource;
  user: EntitySelectSource;
  vendor: EntitySelectSource;
  currency: EntitySelectSource;
}

/**
 * `couponId` is intentionally missing: the Coupon module publishes no
 * `list-dropdown`, so there is no honest picker for it. It stays a
 * relationship-scope-only filter.
 */
export function orderFilters(
  i18n: I18nService,
  sources: OrderFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = orderStatusLabels(i18n);
  const paymentLabels = orderPaymentStatusLabels(i18n);
  const shippingLabels = orderShippingStatusLabels(i18n);

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('orders.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'entity',
      key: 'userId',
      label: i18n.instant('orders.filters.customer'),
      source: sources.user,
    },
    {
      kind: 'entity',
      key: 'vendorId',
      label: i18n.instant('orders.filters.vendor'),
      source: sources.vendor,
    },
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('orders.filters.currency'),
      source: sources.currency,
    },
    {
      key: 'status',
      label: i18n.instant('orders.filters.status'),
      options: Object.values(OrderStatus).map((value) => ({
        label: statusLabels[value] ?? value,
        value,
      })),
    },
    {
      key: 'paymentStatus',
      label: i18n.instant('orders.filters.paymentStatus'),
      options: Object.values(OrderPaymentStatus).map((value) => ({
        label: paymentLabels[value] ?? value,
        value,
      })),
    },
    {
      key: 'shippingStatus',
      label: i18n.instant('orders.filters.shippingStatus'),
      options: Object.values(ShippingStatus).map((value) => ({
        label: shippingLabels[value] ?? value,
        value,
      })),
    },
    {
      kind: 'text',
      key: 'amountRange',
      label: i18n.instant('orders.filters.amountRange'),
      placeholder: i18n.instant('orders.filters.rangePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('orders.filters.dateRange'),
      placeholder: i18n.instant('orders.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
