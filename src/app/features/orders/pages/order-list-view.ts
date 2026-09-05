import { I18nService } from '@core/i18n/i18n.service';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { Order } from '@domain/models/order.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  orderPaymentStatusLabels,
  orderShippingStatusLabels,
  orderStatusLabels,
} from '../order-display.util';

/**
 * The chip label maps and polarity helpers moved to the feature root so the
 * Invoices detail screen can render the 079 embedded `orders[]` breakdown
 * with the same chips (mirrors `refunds/refund-list-view.ts`). They are
 * re-exported here so every existing importer of this module is unchanged.
 */
export {
  orderStatusLabels,
  orderPaymentStatusLabels,
  orderShippingStatusLabels,
  orderStatusVariant,
  orderPaymentStatusVariant,
  orderShippingStatusVariant,
} from '../order-display.util';

/** Sum of the item quantities the list row carries; `null` when unloaded. */
export function orderItemCount(order: Order): number | null {
  return order.items ? order.items.reduce((total, item) => total + (item.quantity ?? 0), 0) : null;
}

/**
 * Label for the umbrella invoice a checkout issued (spec
 * `079-multi-vendor-checkout`). `Admin\OrderController` eager-loads `invoice`
 * on **both** index and show, so `invoice_number` is present whenever
 * `invoice_id` is; the raw id is only a defensive fallback. An order placed
 * before the invoice module landed has neither and keeps readable text —
 * `app-entity-link` drops the anchor for a null id, so nothing links to
 * `/invoices/null`.
 */
export function orderInvoiceLabel(order: Order, dash: string): string {
  return order.invoice_number?.trim() || (order.invoice_id ? `#${order.invoice_id}` : dash);
}

/**
 * Label for the vendor whose products the order holds. Both index and show
 * eager-load `vendor`, so the name is present whenever `vendor_id` is; the raw
 * id is only a defensive fallback. A null `vendor_id` means the order holds
 * tenant/platform-owned products, so it reads `platformOwned` (never `#null`)
 * and `app-entity-link` drops the anchor for the null id.
 */
export function orderVendorLabel(order: Order, platformOwned: string): string {
  return order.vendor?.name?.trim() || (order.vendor_id ? `#${order.vendor_id}` : platformOwned);
}

export function orderColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<Order>[] {
  const dash = i18n.instant('orders.emptyValue');
  const platformOwned = i18n.instant('orders.detail.platformOwned');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'order' as const, id: row.id }),
      key: 'order_number',
      header: i18n.instant('orders.columns.orderNumber'),
    },
    {
      // 079-multi-vendor-checkout: one umbrella invoice owns 1..N orders (one
      // per vendor in the cart). `invoice_id` is the many side and the only
      // link back — invoices carry no `order_id`.
      reference: (row) => ({ type: 'invoice' as const, id: row.invoice_id }),
      key: 'invoice',
      header: i18n.instant('orders.columns.invoice'),
      cell: (row) => orderInvoiceLabel(row, dash),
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
      // One vendor per order (079-multi-vendor-checkout). `vendor` is embedded
      // on the list surface; a null id is a tenant/platform-owned order and
      // `app-entity-link` emits no anchor for it.
      reference: (row) => ({ type: 'vendor' as const, id: row.vendor_id }),
      key: 'vendor',
      header: i18n.instant('orders.columns.vendor'),
      cell: (row) => orderVendorLabel(row, platformOwned),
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
      // The API embeds the translated name; unlike the paginated dropdown
      // lookup, that remains correct for every currency id in the result set.
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('orders.columns.currency'),
      cell: (row) => row.currency?.name?.trim() || (row.currency_id ? `#${row.currency_id}` : dash),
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
