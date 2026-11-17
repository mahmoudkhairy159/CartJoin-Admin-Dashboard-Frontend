import { VENDOR_ADDRESS_PERMISSIONS } from '@features/vendor-addresses/vendor-addresses.permissions';
import { VENDOR_ADDRESS_FILTER_SPEC } from '@features/vendor-addresses/models/vendor-address-filters.model';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '@features/vendor-payout-accounts/vendor-payout-accounts.permissions';
import { VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC } from '@features/vendor-payout-accounts/models/vendor-payout-account-filters.model';
import { RelatedListTab } from '@shared/utils/related-list';
import { SETTLEMENT_PERMISSIONS } from '@features/settlements/settlements.permissions';
import { SETTLEMENT_FILTER_SPEC } from '@features/settlements/models/settlement-filters.model';
import { PAYOUT_FILTER_SPEC } from '@features/settlements/models/payout-filters.model';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import {
  COMMISSION_ADJUSTMENT_FILTER_SPEC,
  COMMISSION_FILTER_SPEC,
} from '@features/commissions/models/commission-filters.model';
import { SUPPORT_TICKET_PERMISSIONS } from '@features/support-tickets/support-tickets.permissions';
import { SUPPORT_TICKET_FILTER_SPEC } from '@features/support-tickets/models/support-ticket-filters.model';
import { WEBHOOK_PERMISSIONS } from '@features/webhooks/webhooks.permissions';
import { WEBHOOK_FILTER_SPEC } from '@features/webhooks/models/webhook-filters.model';
import { WEBHOOK_DELIVERY_FILTER_SPEC } from '@features/webhooks/models/webhook-delivery-filters.model';
import { PRICE_LIST_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { PRICE_LIST_FILTER_SPEC } from '@features/price-lists/models/price-list-filters.model';
import { USER_GROUP_PERMISSIONS } from '@features/user-groups/user-groups.permissions';
import { USER_GROUP_FILTER_SPEC } from '@features/user-groups/models/user-group-filters.model';
import {
  CMS_PAGE_PERMISSIONS,
  CONTENT_BLOCK_PERMISSIONS,
  NAVIGATION_MENU_PERMISSIONS,
} from '@features/cms-moderation/cms-moderation.permissions';
import {
  CMS_PAGE_FILTER_SPEC,
  CONTENT_BLOCK_FILTER_SPEC,
  NAVIGATION_MENU_FILTER_SPEC,
} from '@features/cms-moderation/models/cms-filters.model';
import { SEO_PERMISSIONS } from '@features/seo/seo.permissions';
import {
  SEO_META_FILTER_SPEC,
  SEO_REDIRECT_FILTER_SPEC,
} from '@features/seo/models/seo-filters.model';
import { SEARCH_QUERY_LOG_PERMISSIONS } from '@features/search-query-log/search-query-log.permissions';
import { SEARCH_QUERY_LOG_FILTER_SPEC } from '@features/search-query-log/models/search-query-log-filters.model';
import { TENANT_PERMISSIONS } from '@features/tenants/tenants.permissions';
import { TENANT_FILTER_SPEC } from '@features/tenants/models/tenant-filters.model';
import { NOTIFICATION_PERMISSIONS } from '@features/notifications/notifications.permissions';
import { NOTIFICATION_FILTER_SPEC } from '@features/notifications/models/notification-filters.model';
import { EntityType } from '@shared/utils/entity-destinations';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { PRODUCT_FILTER_SPEC } from '@features/products/models/product-filters.model';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { CATEGORY_FILTER_SPEC } from '@features/categories/models/category-filters.model';
import { BRAND_PERMISSIONS } from '@features/brands/brands.permissions';
import { BRAND_FILTER_SPEC } from '@features/brands/models/brand-filters.model';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { USER_FILTER_SPEC } from '@features/users/models/user-filters.model';
import { BANNER_PERMISSIONS } from '@features/banners/banners.permissions';
import { BANNER_FILTER_SPEC } from '@features/banners/models/banner-filters.model';
import { COUPON_PERMISSIONS } from '@features/coupons/coupons.permissions';
import { COUPON_FILTER_SPEC } from '@features/coupons/models/coupon-filters.model';
import { FLASH_SALE_PERMISSIONS } from '@features/flash-sales/flash-sales.permissions';
import { FLASH_SALE_FILTER_SPEC } from '@features/flash-sales/models/flash-sale-filters.model';
import { FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { FAQ_FILTER_SPEC } from '@features/faqs/models/faq-filters.model';
import { FAQ_CATEGORY_PERMISSIONS } from '@features/faqs/faq-categories.permissions';
import { FAQ_CATEGORY_FILTER_SPEC } from '@features/faqs/models/faq-category-filters.model';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_ADMIN_FILTER_SPEC } from '@features/tenant-admins/models/tenant-admin-filters.model';
import { VENDOR_ADMIN_PERMISSIONS } from '@features/vendor-admins/vendor-admins.permissions';
import { VENDOR_ADMIN_FILTER_SPEC } from '@features/vendor-admins/models/vendor-admin-filters.model';
import { TENANT_VENDOR_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { TENANT_VENDOR_FILTER_SPEC } from '@features/tenant-vendors/models/tenant-vendor-filters.model';
import { COUNTRY_PERMISSIONS } from '@features/geo/geo.permissions';
import { COUNTRY_FILTER_SPEC } from '@features/geo/models/geo-filters.model';
import { COUPON_REDEMPTION_FILTER_SPEC } from '@features/coupons/models/coupon-redemption-filters.model';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { ORDER_FILTER_SPEC } from '@features/orders/models/order-filters.model';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { INVOICE_FILTER_SPEC } from '@features/invoices/models/invoice-filters.model';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import { PAYMENT_FILTER_SPEC } from '@features/payments/models/payment-filters.model';
import { REFUND_PERMISSIONS } from '@features/refunds/refunds.permissions';
import { REFUND_FILTER_SPEC } from '@features/refunds/models/refund-filters.model';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import { RETURN_FILTER_SPEC } from '@features/returns/models/return-filters.model';
import { SHIPMENT_PERMISSIONS } from '@features/shipments/shipments.permissions';
import { SHIPMENT_FILTER_SPEC } from '@features/shipments/models/shipment-filters.model';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { INVENTORY_BALANCE_FILTER_SPEC } from '@features/inventory/models/inventory-balance-filters.model';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import { REVIEW_FILTER_SPEC } from '@features/reviews/models/review-filters.model';

const lists = {
  'vendor-addresses': {
    labelKey: 'vendorAddresses.list.title',
    icon: 'ri-map-pin-line',
    permission: VENDOR_ADDRESS_PERMISSIONS.show,
    filters: VENDOR_ADDRESS_FILTER_SPEC,
    load: () =>
      import('@features/vendor-addresses/pages/vendor-address-list/vendor-address-list.component').then(
        (m) => m.VendorAddressListComponent,
      ),
  },
  'payout-accounts': {
    labelKey: 'vendorPayoutAccounts.list.title',
    icon: 'ri-bank-card-line',
    permission: VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.show,
    filters: VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC,
    load: () =>
      import('@features/vendor-payout-accounts/pages/vendor-payout-account-list/vendor-payout-account-list.component').then(
        (m) => m.VendorPayoutAccountListComponent,
      ),
  },
  products: {
    labelKey: 'nav.products',
    icon: 'ri-shopping-bag-3-line',
    permission: PRODUCT_PERMISSIONS.show,
    filters: PRODUCT_FILTER_SPEC,
    load: () =>
      import('@features/products/pages/product-list/product-list.component').then(
        (m) => m.ProductListComponent,
      ),
  },
  categories: {
    labelKey: 'nav.categories',
    icon: 'ri-node-tree',
    permission: CATEGORY_PERMISSIONS.show,
    filters: CATEGORY_FILTER_SPEC,
    load: () =>
      import('@features/categories/pages/category-list/category-list.component').then(
        (m) => m.CategoryListComponent,
      ),
  },
  brands: {
    labelKey: 'nav.brands',
    icon: 'ri-price-tag-3-line',
    permission: BRAND_PERMISSIONS.show,
    filters: BRAND_FILTER_SPEC,
    load: () =>
      import('@features/brands/pages/brand-list/brand-list.component').then(
        (m) => m.BrandListComponent,
      ),
  },
  users: {
    labelKey: 'nav.users',
    icon: 'ri-user-line',
    permission: USERS_PERMISSIONS.show,
    filters: USER_FILTER_SPEC,
    load: () =>
      import('@features/users/pages/user-list/user-list.component').then(
        (m) => m.UserListComponent,
      ),
  },
  banners: {
    labelKey: 'nav.banners',
    icon: 'ri-image-line',
    permission: BANNER_PERMISSIONS.show,
    filters: BANNER_FILTER_SPEC,
    load: () =>
      import('@features/banners/pages/banner-list/banner-list.component').then(
        (m) => m.BannerListComponent,
      ),
  },
  coupons: {
    labelKey: 'nav.coupons',
    icon: 'ri-ticket-2-line',
    permission: COUPON_PERMISSIONS.show,
    filters: COUPON_FILTER_SPEC,
    load: () =>
      import('@features/coupons/pages/coupon-list/coupon-list.component').then(
        (m) => m.CouponListComponent,
      ),
  },
  'flash-sales': {
    labelKey: 'nav.flashSales',
    icon: 'ri-flashlight-line',
    permission: FLASH_SALE_PERMISSIONS.show,
    filters: FLASH_SALE_FILTER_SPEC,
    load: () =>
      import('@features/flash-sales/pages/flash-sale-list/flash-sale-list.component').then(
        (m) => m.FlashSaleListComponent,
      ),
  },
  faqs: {
    labelKey: 'nav.faqs',
    icon: 'ri-question-line',
    permission: FAQ_PERMISSIONS.show,
    filters: FAQ_FILTER_SPEC,
    load: () =>
      import('@features/faqs/pages/faq-list/faq-list.component').then((m) => m.FaqListComponent),
  },
  'faq-categories': {
    labelKey: 'nav.faqCategories',
    icon: 'ri-stack-line',
    permission: FAQ_CATEGORY_PERMISSIONS.show,
    filters: FAQ_CATEGORY_FILTER_SPEC,
    load: () =>
      import('@features/faqs/pages/faq-category-list/faq-category-list.component').then(
        (m) => m.FaqCategoryListComponent,
      ),
  },
  'tenant-admins': {
    labelKey: 'nav.tenantAdmins',
    icon: 'ri-user-star-line',
    permission: TENANT_ADMIN_PERMISSIONS.show,
    filters: TENANT_ADMIN_FILTER_SPEC,
    load: () =>
      import('@features/tenant-admins/pages/tenant-admin-list/tenant-admin-list.component').then(
        (m) => m.TenantAdminListComponent,
      ),
  },
  'vendor-admins': {
    labelKey: 'nav.vendorAdmins',
    icon: 'ri-user-shared-line',
    permission: VENDOR_ADMIN_PERMISSIONS.show,
    filters: VENDOR_ADMIN_FILTER_SPEC,
    load: () =>
      import('@features/vendor-admins/pages/vendor-admin-list/vendor-admin-list.component').then(
        (m) => m.VendorAdminListComponent,
      ),
  },
  'tenant-vendors': {
    labelKey: 'nav.tenantVendors',
    icon: 'ri-links-line',
    permission: TENANT_VENDOR_PERMISSIONS.show,
    filters: TENANT_VENDOR_FILTER_SPEC,
    load: () =>
      import('@features/tenant-vendors/pages/tenant-vendor-list/tenant-vendor-list.component').then(
        (m) => m.TenantVendorListComponent,
      ),
  },
  countries: {
    labelKey: 'nav.countries',
    icon: 'ri-earth-line',
    permission: COUNTRY_PERMISSIONS.show,
    filters: COUNTRY_FILTER_SPEC,
    load: () =>
      import('@features/geo/pages/geo-list/geo-list.component').then((m) => m.GeoListComponent),
  },
  orders: {
    labelKey: 'nav.orders',
    icon: 'ri-list-check',
    permission: ORDER_PERMISSIONS.show,
    filters: ORDER_FILTER_SPEC,
    load: () =>
      import('@features/orders/pages/order-list/order-list.component').then(
        (m) => m.OrderListComponent,
      ),
  },
  invoices: {
    labelKey: 'nav.invoices',
    icon: 'ri-bill-line',
    permission: INVOICE_PERMISSIONS.show,
    filters: INVOICE_FILTER_SPEC,
    load: () =>
      import('@features/invoices/pages/invoice-list/invoice-list.component').then(
        (m) => m.InvoiceListComponent,
      ),
  },
  payments: {
    labelKey: 'nav.payments',
    icon: 'ri-bank-card-line',
    permission: PAYMENT_PERMISSIONS.show,
    filters: PAYMENT_FILTER_SPEC,
    load: () =>
      import('@features/payments/pages/payment-list/payment-list.component').then(
        (m) => m.PaymentListComponent,
      ),
  },
  refunds: {
    labelKey: 'nav.refunds',
    icon: 'ri-arrow-go-back-line',
    permission: REFUND_PERMISSIONS.show,
    filters: REFUND_FILTER_SPEC,
    load: () =>
      import('@features/refunds/pages/refund-list/refund-list.component').then(
        (m) => m.RefundListComponent,
      ),
  },
  returns: {
    labelKey: 'nav.returns',
    icon: 'ri-arrow-go-back-fill',
    permission: RETURN_PERMISSIONS.show,
    filters: RETURN_FILTER_SPEC,
    load: () =>
      import('@features/returns/pages/return-list/return-list.component').then(
        (m) => m.ReturnListComponent,
      ),
  },
  'inventory-balances': {
    labelKey: 'nav.inventoryBalances',
    icon: 'ri-stack-line',
    permission: INVENTORY_PERMISSIONS.show,
    filters: INVENTORY_BALANCE_FILTER_SPEC,
    load: () =>
      import('@features/inventory/pages/inventory-balance-list/inventory-balance-list.component').then(
        (m) => m.InventoryBalanceListComponent,
      ),
  },
  shipments: {
    labelKey: 'nav.shipments',
    icon: 'ri-truck-line',
    permission: SHIPMENT_PERMISSIONS.show,
    filters: SHIPMENT_FILTER_SPEC,
    load: () =>
      import('@features/shipments/pages/shipment-list/shipment-list.component').then(
        (m) => m.ShipmentListComponent,
      ),
  },
  reviews: {
    labelKey: 'nav.reviews',
    icon: 'ri-chat-quote-line',
    permission: REVIEW_PERMISSIONS.show,
    filters: REVIEW_FILTER_SPEC,
    load: () =>
      import('@features/reviews/pages/review-list/review-list.component').then(
        (m) => m.ReviewListComponent,
      ),
  },
  settlements: {
    labelKey: 'nav.settlements',
    icon: 'ri-exchange-dollar-line',
    permission: SETTLEMENT_PERMISSIONS.showAll,
    filters: SETTLEMENT_FILTER_SPEC,
    load: () =>
      import('@features/settlements/pages/settlement-list/settlement-list.component').then(
        (m) => m.SettlementListComponent,
      ),
  },
  payouts: {
    labelKey: 'nav.payouts',
    icon: 'ri-bank-line',
    permission: SETTLEMENT_PERMISSIONS.showAll,
    filters: PAYOUT_FILTER_SPEC,
    load: () =>
      import('@features/settlements/pages/payout-list/payout-list.component').then(
        (m) => m.PayoutListComponent,
      ),
  },
  commissions: {
    labelKey: 'nav.commissions',
    icon: 'ri-percent-line',
    permission: COMMISSION_PERMISSIONS.show,
    filters: COMMISSION_FILTER_SPEC,
    load: () =>
      import('@features/commissions/pages/commission-list/commission-list.component').then(
        (m) => m.CommissionListComponent,
      ),
  },
  'commission-adjustments': {
    labelKey: 'nav.commissionAdjustments',
    icon: 'ri-edit-2-line',
    permission: COMMISSION_PERMISSIONS.show,
    filters: COMMISSION_ADJUSTMENT_FILTER_SPEC,
    load: () =>
      import('@features/commissions/pages/commission-adjustment-list/commission-adjustment-list.component').then(
        (m) => m.CommissionAdjustmentListComponent,
      ),
  },
  'support-tickets': {
    labelKey: 'nav.supportTickets',
    icon: 'ri-customer-service-2-line',
    permission: SUPPORT_TICKET_PERMISSIONS.show,
    filters: SUPPORT_TICKET_FILTER_SPEC,
    load: () =>
      import('@features/support-tickets/pages/support-ticket-list/support-ticket-list.component').then(
        (m) => m.SupportTicketListComponent,
      ),
  },
  webhooks: {
    labelKey: 'nav.webhooks',
    icon: 'ri-webhook-line',
    permission: WEBHOOK_PERMISSIONS.show,
    filters: WEBHOOK_FILTER_SPEC,
    load: () =>
      import('@features/webhooks/pages/webhook-list/webhook-list.component').then(
        (m) => m.WebhookListComponent,
      ),
  },
  'webhook-deliveries': {
    labelKey: 'nav.webhookDeliveries',
    icon: 'ri-send-plane-line',
    permission: WEBHOOK_PERMISSIONS.show,
    filters: WEBHOOK_DELIVERY_FILTER_SPEC,
    load: () =>
      import('@features/webhooks/pages/webhook-delivery-list/webhook-delivery-list.component').then(
        (m) => m.WebhookDeliveryListComponent,
      ),
  },
  'price-lists': {
    labelKey: 'nav.priceLists',
    icon: 'ri-price-tag-3-line',
    permission: PRICE_LIST_PERMISSIONS.show,
    filters: PRICE_LIST_FILTER_SPEC,
    load: () =>
      import('@features/price-lists/pages/price-list-list/price-list-list.component').then(
        (m) => m.PriceListListComponent,
      ),
  },
  'user-groups': {
    labelKey: 'nav.userGroups',
    icon: 'ri-group-2-line',
    permission: USER_GROUP_PERMISSIONS.show,
    filters: USER_GROUP_FILTER_SPEC,
    load: () =>
      import('@features/user-groups/pages/user-group-list/user-group-list.component').then(
        (m) => m.UserGroupListComponent,
      ),
  },
  'cms-pages': {
    labelKey: 'nav.cmsPages',
    icon: 'ri-pages-line',
    permission: CMS_PAGE_PERMISSIONS.show,
    filters: CMS_PAGE_FILTER_SPEC,
    load: () =>
      import('@features/cms-moderation/pages/cms-page-list/cms-page-list.component').then(
        (m) => m.CmsPageListComponent,
      ),
  },
  'content-blocks': {
    labelKey: 'nav.contentBlocks',
    icon: 'ri-layout-grid-line',
    permission: CONTENT_BLOCK_PERMISSIONS.show,
    filters: CONTENT_BLOCK_FILTER_SPEC,
    load: () =>
      import('@features/cms-moderation/pages/content-block-list/content-block-list.component').then(
        (m) => m.ContentBlockListComponent,
      ),
  },
  'navigation-menus': {
    labelKey: 'nav.navigationMenus',
    icon: 'ri-menu-2-line',
    permission: NAVIGATION_MENU_PERMISSIONS.show,
    filters: NAVIGATION_MENU_FILTER_SPEC,
    load: () =>
      import('@features/cms-moderation/pages/navigation-menu-list/navigation-menu-list.component').then(
        (m) => m.NavigationMenuListComponent,
      ),
  },
  'seo-meta': {
    labelKey: 'nav.seoMeta',
    icon: 'ri-seo-line',
    permission: SEO_PERMISSIONS.metaShow,
    filters: SEO_META_FILTER_SPEC,
    load: () =>
      import('@features/seo/pages/seo-meta-list/seo-meta-list.component').then(
        (m) => m.SeoMetaListComponent,
      ),
  },
  'seo-redirects': {
    labelKey: 'nav.seoRedirects',
    icon: 'ri-arrow-left-right-line',
    permission: SEO_PERMISSIONS.redirectsShow,
    filters: SEO_REDIRECT_FILTER_SPEC,
    load: () =>
      import('@features/seo/pages/seo-redirect-list/seo-redirect-list.component').then(
        (m) => m.SeoRedirectListComponent,
      ),
  },
  'search-query-log': {
    labelKey: 'nav.searchQueryLog',
    icon: 'ri-search-eye-line',
    permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
    filters: SEARCH_QUERY_LOG_FILTER_SPEC,
    load: () =>
      import('@features/search-query-log/pages/search-query-log-list/search-query-log-list.component').then(
        (m) => m.SearchQueryLogListComponent,
      ),
  },
  tenants: {
    labelKey: 'nav.tenants',
    icon: 'ri-building-line',
    permission: TENANT_PERMISSIONS.show,
    filters: TENANT_FILTER_SPEC,
    load: () =>
      import('@features/tenants/pages/tenant-list/tenant-list.component').then(
        (m) => m.TenantListComponent,
      ),
  },
  notifications: {
    labelKey: 'nav.notifications',
    icon: 'ri-notification-3-line',
    permission: NOTIFICATION_PERMISSIONS.show,
    filters: NOTIFICATION_FILTER_SPEC,
    load: () =>
      import('@features/notifications/pages/notification-list/notification-list.component').then(
        (m) => m.NotificationListComponent,
      ),
  },
  redemptions: {
    labelKey: 'coupons.columns.redemptions',
    icon: 'ri-coupon-line',
    permission: COUPON_PERMISSIONS.redemptionsShow,
    filters: COUPON_REDEMPTION_FILTER_SPEC,
    load: () =>
      import('@features/coupons/pages/coupon-redemptions/coupon-redemptions.component').then(
        (m) => m.CouponRedemptionsComponent,
      ),
  },
} as const;

const NO_TABS: readonly RelatedListTab[] = Object.freeze([]);

/**
 * Descriptors are pure in `(type, id)`, so they are memoized: a detail page
 * recomputes them on every parent reload, and a fresh array would change the
 * `[tab]` input identity, tearing down and refetching whichever related list
 * is open. The cache is bounded because only the visited records are keyed.
 */
const tabCache = new Map<string, readonly RelatedListTab[]>();
const TAB_CACHE_LIMIT = 16;

/** Verified admin controller whitelists + model/filter relations. Existing bespoke tabs stay in their host. */
export function relatedDetailTabs(
  type: EntityType,
  id: number | null | undefined,
): readonly RelatedListTab[] {
  if (!id || !Number.isSafeInteger(id) || id < 1) return NO_TABS;

  const cacheKey = `${type}:${id}`;
  const cached = tabCache.get(cacheKey);
  if (cached) return cached;

  const tabs = buildRelatedDetailTabs(type, id);
  if (tabCache.size >= TAB_CACHE_LIMIT) {
    tabCache.delete(tabCache.keys().next().value as string);
  }
  tabCache.set(cacheKey, tabs);
  return tabs;
}

function buildRelatedDetailTabs(type: EntityType, id: number): readonly RelatedListTab[] {
  const tab = (
    key: keyof typeof lists,
    filter: string,
    inputs?: Record<string, unknown>,
  ): RelatedListTab => ({
    ...lists[key],
    id: key,
    scope: filter ? { [filter]: id } : {},
    inputs,
  });
  switch (type) {
    case 'tenant':
      // Grouped for scan-ability: people → vendor operations → catalog →
      // marketing → commerce → finance → platform. Mirrors the sidebar. The
      // tenant's own admins, branches, roles, taxes and vendor links are
      // embedded by the detail page itself, so they are not repeated here.
      return [
        tab('users', 'customerTenantId'),
        tab('user-groups', 'tenantId'),
        tab('products', 'tenantId'),
        tab('categories', 'tenantId'),
        tab('brands', 'tenantId'),
        tab('price-lists', 'tenantId'),
        tab('banners', 'tenantId'),
        tab('coupons', 'tenantId'),
        tab('flash-sales', 'tenantId'),
        tab('vendor-addresses', 'tenantId'),
        tab('payout-accounts', 'tenantId'),
        tab('faq-categories', 'tenantId'),
        tab('faqs', 'tenantId'),
        tab('orders', 'tenantId'),
        // InvoiceFilter::tenantId() — added by the 2026-09-10 backend pass.
        tab('invoices', 'tenantId'),
        tab('payments', 'tenantId'),
        tab('refunds', 'tenantId'),
        // ReturnRequestFilter::tenantId() — cross-tenant RMA oversight.
        tab('returns', 'tenantId'),
        tab('inventory-balances', 'tenantId'),
        tab('shipments', 'tenantId'),
        tab('reviews', 'tenantId'),
        tab('settlements', 'tenantId'),
        tab('payouts', 'tenantId'),
        tab('commissions', 'tenantId'),
        tab('commission-adjustments', 'tenantId'),
        tab('support-tickets', 'tenantId'),
        tab('webhooks', 'tenantId'),
        tab('webhook-deliveries', 'tenantId'),
        tab('cms-pages', 'tenantId'),
        tab('content-blocks', 'tenantId'),
        tab('navigation-menus', 'tenantId'),
        tab('seo-meta', 'tenantId'),
        tab('seo-redirects', 'tenantId'),
        tab('search-query-log', 'tenantId'),
      ];
    case 'country':
      return [tab('vendor-addresses', 'countryId')];
    case 'user':
      // OrderFilter::userId() — orders.user_id is nullable (ON DELETE SET NULL),
      // so a guest/orphaned order simply never appears under a customer.
      return [
        tab('orders', 'userId'),
        // PaymentFilter::userId() — the customer's payments.
        tab('payments', 'userId'),
        // ReturnRequestFilter::userId() — the customer's return requests.
        tab('returns', 'userId'),
        // ReviewFilter::userId() — every review this customer has written.
        tab('reviews', 'userId'),
        // NotificationFilter::userId() — what the platform sent this customer.
        tab('notifications', 'userId'),
      ];
    case 'order':
      return [
        // PaymentFilter::orderId() — the payments charged against this order.
        tab('payments', 'orderId'),
        // RefundFilter::orderId() — an order's refund history.
        tab('refunds', 'orderId'),
        // ReturnRequestFilter::orderId() — the order's return requests (RMAs).
        tab('returns', 'orderId'),
        // ShipmentFilter::orderId() — whitelisted on admin since 2026-09-11.
        tab('shipments', 'orderId'),
        // OrderItemCommissionFilter / CommissionAdjustmentFilter ::orderId().
        tab('commissions', 'orderId'),
        tab('commission-adjustments', 'orderId'),
      ];
    case 'payment':
      // RefundFilter::paymentId() — a payment's refund attempts.
      return [tab('refunds', 'paymentId')];
    case 'invoice':
      // PaymentFilter::invoiceId() — the umbrella payment(s) charged against
      // this invoice (079-multi-vendor-checkout: `payments.invoice_id` set,
      // `payments.order_id` null).
      //
      // No Orders tab: `OrderFilter` implements no `invoiceId()` method, so a
      // server-filtered orders list is impossible. The invoice's child orders
      // arrive **complete** inside the show response's `orders[]`, and the
      // detail page renders that embedded set directly rather than simulating
      // pagination over a partial page (CLAUDE.md relationship-navigation).
      //
      // No Refunds tab either: `RefundFilter` has no `invoiceId()` — refunds
      // hang off an order or a payment, so they are reachable one hop down.
      return [tab('payments', 'invoiceId')];
    case 'vendor':
      // The vendor's admins, roles, documents, payout accounts and addresses
      // are embedded by the detail page itself. `orders.vendor_id` is a real
      // FK since 079-multi-vendor-checkout, so the Orders tab lands on the
      // list pre-filtered by `?vendorId=`.
      return [
        tab('tenant-vendors', 'vendorId'),
        // TenantFilter::vendorId() — the storefronts this vendor trades on.
        tab('tenants', 'vendorId'),
        tab('products', 'vendorId'),
        // InventoryBalanceFilter::vendorId() — whitelisted on admin 2026-09-11.
        tab('inventory-balances', 'vendorId'),
        tab('orders', 'vendorId'),
        // ShipmentFilter::vendorId() — whitelisted on admin 2026-09-11.
        tab('shipments', 'vendorId'),
        tab('commissions', 'vendorId'),
        tab('commission-adjustments', 'vendorId'),
        tab('settlements', 'vendorId'),
        tab('payouts', 'vendorId'),
      ];
    case 'product':
      return [
        // OrderFilter::productId() — orders carrying a line of this product
        // (added 2026-09-11).
        tab('orders', 'productId'),
        // InventoryBalanceFilter::productId() — every variant's balances.
        tab('inventory-balances', 'productId'),
        // ReviewFilter::productId() — `product_id` is a soft reference (no FK),
        // so a review can outlive its product; the tab is simply empty then.
        tab('reviews', 'productId'),
      ];
    case 'brand':
      return [tab('products', 'brandId')];
    case 'category':
      return [
        { ...tab('categories', 'parentId'), id: 'children', labelKey: 'relationships.children' },
        tab('products', 'categoryId'),
      ];
    case 'currency':
      // RefundFilter has no currencyId() method (unlike Order/Payment), so a
      // "Refunds" tab here is deliberately omitted rather than rendered
      // unfiltered — see CLAUDE.md relationship-navigation rules.
      return [
        tab('countries', 'currencyId', { level: 'country' }),
        tab('orders', 'currencyId'),
        tab('payments', 'currencyId'),
        tab('price-lists', 'currencyId'),
        tab('commissions', 'currencyId'),
        tab('commission-adjustments', 'currencyId'),
        tab('settlements', 'currencyId'),
        tab('payouts', 'currencyId'),
      ];
    case 'tenant-role':
      return [tab('tenant-admins', 'roleId')];
    case 'vendor-role':
      return [tab('vendor-admins', 'roleId')];
    case 'coupon':
      // OrderFilter::couponId() matches orders.coupon_id — the FK the admin
      // OrderResource omits, which is why the tab is the only way to reach it.
      return [tab('redemptions', ''), tab('orders', 'couponId')];
    default:
      return NO_TABS;
  }
}
