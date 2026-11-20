import { OrderStatus } from '@domain/enums/order-status';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { ProductStatus } from '@domain/enums/product-status';
import { ReviewStatus } from '@domain/enums/review-status';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { ChartColorRole } from '@shared/charts/chart-colors.util';
import { ChartAxisSeries } from '@shared/components/chart/chart.component';

import { DashboardTileStatus } from './components/dashboard-tile/dashboard-tile.component';
import { DASHBOARD_PERMISSIONS } from './dashboard.permissions';
import {
  DASHBOARD_WIDGET_KEYS,
  DashboardCatalog,
  DashboardCustomers,
  DashboardOverviewMetrics,
  DashboardStatusBucket,
  DashboardTrendPoint,
  DashboardTopRow,
  DashboardWidget,
  DashboardWidgetCounter,
  DashboardWidgetKey,
} from './models/dashboard-widget.model';

/**
 * Per-tile lifecycle. Every widget owns its own instance, so one slow or
 * failing call never blocks or breaks the others.
 *
 * - `loading` — the tile's own skeleton.
 * - `ready` — `available: true`, data rendered.
 * - `unavailable` — `available: false`, an **in-band** state, not an error.
 * - `hidden` — a **404**: the server-side key registry no longer lists this
 *   key. Degrade to nothing at all, never a crashed dashboard.
 * - `error` — anything else: the tile's own inline error and retry.
 */
export interface DashboardWidgetState {
  readonly refreshing?: boolean;
  readonly status: DashboardTileStatus;
  readonly widget: DashboardWidget | null;
  readonly errorMessage: string;
}

/** One row of the "needs attention" queue: a counter that leads somewhere. */
export interface AttentionItem {
  readonly id: string;
  readonly icon: string;
  readonly labelKey: string;
  readonly count: number | null;
  readonly tone: 'danger' | 'warning' | 'neutral';
  readonly link: readonly string[];
  readonly query: Record<string, string | number>;
  readonly permission: (typeof DASHBOARD_PERMISSIONS)[keyof typeof DASHBOARD_PERMISSIONS];
}

export const JUMP_LINK_LIMIT = 8;

export const INITIAL_STATE: DashboardWidgetState = {
  status: 'loading',
  widget: null,
  errorMessage: 'errors.generic',
};

/** Icon per counter, so the KPI tiles and the attention queue agree visually. */
export const COUNTER_ICONS: Record<DashboardWidgetCounter, string> = {
  orders: 'ri-shopping-bag-3-line',
  tenants: 'ri-community-line',
  vendors: 'ri-store-2-line',
  failed_payments: 'ri-bank-card-line',
  pending_vendor_approvals: 'ri-user-follow-line',
  open_support_tickets: 'ri-customer-service-2-line',
};

export function initialStates(): Record<DashboardWidgetKey, DashboardWidgetState> {
  return DASHBOARD_WIDGET_KEYS.reduce(
    (accumulator, key) => {
      accumulator[key] = INITIAL_STATE;
      return accumulator;
    },
    {} as Record<DashboardWidgetKey, DashboardWidgetState>,
  );
}

/**
 * Orders (count) and revenue (money, coerced only to place the point).
 *
 * `Number(...)` on `revenue` is plotting-only coercion; the figure the operator
 * reads is still the backend's string.
 */
export function trendSeriesFor(
  points: readonly DashboardTrendPoint[],
  ordersLabel: string,
  revenueLabel: string,
): ChartAxisSeries {
  return [
    {
      name: revenueLabel,
      type: 'line',
      data: points.map((point) => Number(point.revenue)),
    },
    {
      name: ordersLabel,
      type: 'column',
      data: points.map((point) => point.orders),
    },
  ];
}

export function paymentSeriesFor(
  buckets: readonly DashboardStatusBucket[],
  label: string,
): ChartAxisSeries {
  return [
    {
      name: label,
      data: buckets.map((bucket) => bucket.count),
    },
  ];
}

/**
 * Counters that ask for action, each pointing at the list that resolves it.
 * A zero counter still renders — an empty queue is good news worth seeing —
 * but drops its tone.
 */
export function dashboardAttentionItems(
  overview: DashboardOverviewMetrics | null,
  catalog: DashboardCatalog | null,
  customers: DashboardCustomers | null,
): readonly AttentionItem[] {
  const items: readonly AttentionItem[] = [
    {
      id: 'failed_payments',
      icon: COUNTER_ICONS.failed_payments,
      labelKey: 'page.dashboard.widgets.metrics.failed_payments',
      count: overview?.failed_payments ?? null,
      tone: 'danger',
      link: ['/payments'],
      query: { status: PaymentPaymentStatus.FAILED },
      permission: DASHBOARD_PERMISSIONS.payments,
    },
    {
      id: 'pending_vendor_approvals',
      icon: COUNTER_ICONS.pending_vendor_approvals,
      labelKey: 'page.dashboard.widgets.metrics.pending_vendor_approvals',
      count: customers?.pending_vendor_approvals ?? overview?.pending_vendor_approvals ?? null,
      tone: 'warning',
      link: ['/tenant-vendors'],
      query: { status: TenantVendorStatus.PENDING },
      permission: DASHBOARD_PERMISSIONS.tenantVendors,
    },
    {
      id: 'open_support_tickets',
      icon: COUNTER_ICONS.open_support_tickets,
      labelKey: 'page.dashboard.widgets.metrics.open_support_tickets',
      count: overview?.open_support_tickets ?? null,
      tone: 'warning',
      link: ['/support-tickets'],
      query: {},
      permission: DASHBOARD_PERMISSIONS.supportTickets,
    },
    {
      id: 'products_under_review',
      icon: 'ri-shopping-bag-line',
      labelKey: 'page.dashboard.attention.productsUnderReview',
      count: catalog?.products_under_review ?? null,
      tone: 'neutral',
      link: ['/products'],
      query: { status: ProductStatus.UNDER_REVIEW },
      permission: DASHBOARD_PERMISSIONS.products,
    },
    {
      id: 'pending_reviews',
      icon: 'ri-star-half-line',
      labelKey: 'page.dashboard.attention.pendingReviews',
      count: catalog?.pending_reviews ?? null,
      tone: 'neutral',
      link: ['/reviews'],
      query: { status: ReviewStatus.PENDING },
      permission: DASHBOARD_PERMISSIONS.reviews,
    },
  ];
  return items;
}

/**
 * Share of the best row, for the Tagus sales-by-locations progress bars.
 * Comparison only — the displayed figure is still the string.
 */
export function shareOfBest(row: DashboardTopRow, rows: readonly DashboardTopRow[]): number {
  const best = Number(rows[0]?.revenue ?? 0);
  const value = Number(row.revenue);
  if (!Number.isFinite(best) || best <= 0 || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(4, Math.round((value / best) * 100));
}

/** `YYYY-MM-DD HH:00` → `HH:00`; `YYYY-MM-DD` → short localized day. */
export function dashboardBucketLabel(bucket: string, locale: string): string {
  if (bucket.length > 10) {
    const date = new Date(bucket.replace(' ', 'T'));
    return Number.isNaN(date.getTime())
      ? bucket.slice(11)
      : new Intl.DateTimeFormat(locale, {
          hour: 'numeric',
          hour12: true,
          numberingSystem: 'latn',
        }).format(date);
  }
  const date = new Date(`${bucket}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? bucket
    : new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date);
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function statusRole(status: string): ChartColorRole {
  switch (status) {
    case OrderStatus.PENDING:
      return 'warning';
    case OrderStatus.CONFIRMED:
      return 'muted';
    case OrderStatus.PROCESSING:
      return 'warning';
    case OrderStatus.SHIPPED:
      return 'muted';
    case OrderStatus.DELIVERED:
      return 'positive';
    case OrderStatus.CANCELLED:
      return 'negative';
    case OrderStatus.REFUND_REQUESTED:
      return 'warning';
    case OrderStatus.REFUNDED:
      return 'muted';
    default:
      return 'primary';
  }
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function paymentRole(status: string): ChartColorRole {
  switch (status) {
    case PaymentPaymentStatus.PENDING:
      return 'warning';
    case PaymentPaymentStatus.AWAITING_CONFIRMATION:
      return 'warning';
    case PaymentPaymentStatus.PENDING_APPROVAL:
      return 'warning';
    case PaymentPaymentStatus.PAID:
      return 'positive';
    case PaymentPaymentStatus.FAILED:
      return 'negative';
    case PaymentPaymentStatus.PARTIAL_REFUND:
      return 'muted';
    case PaymentPaymentStatus.REFUNDED:
      return 'muted';
    default:
      return 'primary';
  }
}
