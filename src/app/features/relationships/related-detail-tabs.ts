import { VENDOR_ADDRESS_PERMISSIONS } from '@features/vendor-addresses/vendor-addresses.permissions';
import { VENDOR_ADDRESS_FILTER_SPEC } from '@features/vendor-addresses/models/vendor-address-filters.model';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '@features/vendor-payout-accounts/vendor-payout-accounts.permissions';
import { VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC } from '@features/vendor-payout-accounts/models/vendor-payout-account-filters.model';
import { RelatedListTab } from '@shared/utils/related-list';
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
      import(
        '@features/inventory/pages/inventory-balance-list/inventory-balance-list.component'
      ).then((m) => m.InventoryBalanceListComponent),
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
      // marketing → support. Mirrors the sidebar's information architecture.
      return [
        tab('users', 'tenantId'),
        tab('products', 'tenantId'),
        tab('categories', 'tenantId'),
        tab('brands', 'tenantId'),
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
        // InventoryBalanceFilter::tenantId() — the only viable relationship
        // tab for this feature: no product-variant or inventory-location
        // list feature exists on this admin surface to embed the other two
        // scope keys onto.
        tab('inventory-balances', 'tenantId'),
        // ShipmentFilter::tenantId() — `tenantId` is the only filter key that
        // survives `ShipmentController`'s inherited whitelist (SHIP-OPEN-4:
        // `orderId`/`vendorId` are implemented on the filter class but dead
        // on admin), so a tenant-scoped tab is the only reachable
        // shipments relationship on this surface.
        tab('shipments', 'tenantId'),
        // ReviewFilter::tenantId() — cross-tenant review oversight scoped to
        // one storefront. Verified against the filter class; the admin
        // controller forwards `$request->query()` wholesale, so the key lands.
        tab('reviews', 'tenantId'),
      ];
    case 'country':
      return [tab('vendor-addresses', 'countryId')];
    case 'user':
      // OrderFilter::userId() — orders.user_id is nullable (ON DELETE SET NULL),
      // so a guest/orphaned order simply never appears under a customer.
      return [
        tab('orders', 'userId'),
        // ReturnRequestFilter::userId() — the customer's return requests.
        tab('returns', 'userId'),
        // ReviewFilter::userId() — every review this customer has written, the
        // view an abuse investigation actually starts from.
        tab('reviews', 'userId'),
      ];
    case 'order':
      // RefundFilter::orderId() — an order's refund history (its payment's
      // refunds). Payments are already embedded in the order show response.
      return [
        tab('refunds', 'orderId'),
        // ReturnRequestFilter::orderId() — the order's return requests (RMAs).
        tab('returns', 'orderId'),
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
      // `orders.vendor_id` is a real FK since 079-multi-vendor-checkout (one
      // order per vendor), and OrderFilter::vendorId() matches it directly, so
      // the Orders tab lands on the list pre-filtered by `?vendorId=`.
      return [tab('products', 'vendorId'), tab('tenant-vendors', 'vendorId'), tab('orders', 'vendorId')];
    case 'product':
      // ReviewFilter::productId() — the reviews on one product. `product_id`
      // is a soft reference (no FK, Review.php:63-71), so a review can outlive
      // its product; the tab simply returns an empty list in that case.
      return [tab('reviews', 'productId')];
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
