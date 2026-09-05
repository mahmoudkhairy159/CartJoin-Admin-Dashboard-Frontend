import { NavItem } from '@core/models/nav-item.model';
import { ADMIN_PERMISSIONS } from '@features/admins/admins.permissions';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { BRAND_PERMISSIONS } from '@features/brands/brands.permissions';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { COUPON_PERMISSIONS } from '@features/coupons/coupons.permissions';
import { BANNER_PERMISSIONS } from '@features/banners/banners.permissions';
import { FLASH_SALE_PERMISSIONS } from '@features/flash-sales/flash-sales.permissions';
import {
  COLOR_PERMISSIONS,
  CONFIG_PERMISSIONS,
  TAG_PERMISSIONS,
} from '@features/core/core.permissions';
import { CURRENCY_PERMISSIONS } from '@features/currencies/currencies.permissions';
import { FAQ_CATEGORY_PERMISSIONS } from '@features/faqs/faq-categories.permissions';
import { FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { FEATURE_FLAG_PERMISSIONS } from '@features/feature-flags/feature-flags.permissions';
import {
  CITY_PERMISSIONS,
  COUNTRY_PERMISSIONS,
  STATE_PERMISSIONS,
} from '@features/geo/geo.permissions';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import {
  PAYOUT_PERMISSIONS,
  SETTLEMENT_PERMISSIONS,
} from '@features/settlements/settlements.permissions';
import { WALLET_PERMISSIONS } from '@features/wallet/wallet.permissions';
import { GIFT_CARD_PERMISSIONS } from '@features/gift-cards/gift-cards.permissions';
import { LOYALTY_PERMISSIONS } from '@features/loyalty/loyalty.permissions';
import { PRICE_LIST_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { USER_GROUP_PERMISSIONS } from '@features/user-groups/user-groups.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import { REFUND_PERMISSIONS } from '@features/refunds/refunds.permissions';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import { SHIPMENT_PERMISSIONS } from '@features/shipments/shipments.permissions';
import { SHIPPING_PROVIDER_PERMISSIONS } from '@features/shipping-providers/shipping-providers.permissions';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { PLATFORM_SETTINGS_PERMISSIONS } from '@features/platform-settings/platform-settings.permissions';
import { ROLE_PERMISSIONS } from '@features/roles/roles.permissions';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_VENDOR_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { TENANT_PERMISSIONS } from '@features/tenants/tenants.permissions';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { VENDOR_ADMIN_PERMISSIONS } from '@features/vendor-admins/vendor-admins.permissions';
import { VENDOR_PERMISSIONS } from '@features/vendors/vendors.permissions';
import { AUDIT_LOG_PERMISSIONS } from '@features/audit-logs/audit-logs.permissions';
import { SEARCH_QUERY_LOG_PERMISSIONS } from '@features/search-query-log/search-query-log.permissions';
import { WEBHOOK_PERMISSIONS } from '@features/webhooks/webhooks.permissions';
import { NOTIFICATION_PERMISSIONS } from '@features/notifications/notifications.permissions';
import { REPORT_PERMISSIONS } from '@features/reports/reports.permissions';
import { JOB_CENTER_PERMISSIONS } from '@features/jobs/jobs.permissions';
import { SUPPORT_TICKET_PERMISSIONS } from '@features/support-tickets/support-tickets.permissions';
import {
  CMS_PAGE_PERMISSIONS,
  CONTENT_BLOCK_PERMISSIONS,
  NAVIGATION_MENU_PERMISSIONS,
} from '@features/cms-moderation/cms-moderation.permissions';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import { SEO_PERMISSIONS } from '@features/seo/seo.permissions';
import { STOREFRONT_SETTINGS_PERMISSIONS } from '@features/storefront-settings/storefront-settings.permissions';

const MAIN_SECTION = 'nav.sections.main';

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: 'dashboard.show',
    section: MAIN_SECTION,
  },
  {
    label: 'nav.administration',
    icon: 'ri-shield-user-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.roles',
        icon: 'ri-user-settings-line',
        route: '/roles',
        permission: ROLE_PERMISSIONS.show,
      },
      {
        label: 'nav.admins',
        icon: 'ri-admin-line',
        route: '/admins',
        permission: ADMIN_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.tenancy',
    icon: 'ri-building-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.tenants',
        icon: 'ri-store-2-line',
        route: '/tenants',
        permission: TENANT_PERMISSIONS.show,
      },
      {
        label: 'nav.branches',
        icon: 'ri-map-pin-line',
        route: '/tenant-branches',
        permission: TENANT_BRANCH_PERMISSIONS.show,
      },
      {
        label: 'nav.tenantAdmins',
        icon: 'ri-user-star-line',
        route: '/tenant-admins',
        permission: TENANT_ADMIN_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.marketplace',
    icon: 'ri-store-3-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.vendors',
        icon: 'ri-store-2-line',
        route: '/vendors',
        permission: VENDOR_PERMISSIONS.show,
      },
      {
        label: 'nav.vendorAdmins',
        icon: 'ri-user-star-line',
        route: '/vendor-admins',
        permission: VENDOR_ADMIN_PERMISSIONS.show,
      },
      {
        label: 'nav.tenantVendors',
        icon: 'ri-links-line',
        route: '/tenant-vendors',
        permission: TENANT_VENDOR_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.catalog',
    icon: 'ri-layout-grid-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.categories',
        icon: 'ri-node-tree',
        route: '/categories',
        permission: CATEGORY_PERMISSIONS.show,
      },
      {
        label: 'nav.brands',
        icon: 'ri-price-tag-3-line',
        route: '/brands',
        permission: BRAND_PERMISSIONS.show,
      },
      {
        label: 'nav.products',
        icon: 'ri-shopping-bag-3-line',
        route: '/products',
        permission: PRODUCT_PERMISSIONS.show,
      },
      {
        label: 'nav.coupons',
        icon: 'ri-ticket-2-line',
        route: '/coupons',
        permission: COUPON_PERMISSIONS.show,
      },
      {
        label: 'nav.banners',
        icon: 'ri-image-line',
        route: '/banners',
        permission: BANNER_PERMISSIONS.show,
      },
      {
        label: 'nav.flashSales',
        icon: 'ri-flashlight-line',
        route: '/flash-sales',
        permission: FLASH_SALE_PERMISSIONS.show,
      },
    ],
  },
  {
    // Commerce oversight: read-only cross-tenant views of transactional data.
    // Ordered by the checkout lifecycle — order → invoice → payment → shipment
    // → return → refund — followed by the supporting registries that feed it.
    label: 'nav.commerce',
    icon: 'ri-shopping-cart-2-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.invoices',
        icon: 'ri-bill-line',
        route: '/invoices',
        permission: INVOICE_PERMISSIONS.show,
      },
      {
        label: 'nav.payments',
        icon: 'ri-bank-card-line',
        route: '/payments',
        permission: PAYMENT_PERMISSIONS.show,
      },
     
      {
        // Gated on `invoices.export`, not `invoices.show`: an admin may hold
        // the numbering audit without the invoice list, so this entry filters
        // independently rather than hiding behind the Invoices link.
        label: 'nav.invoiceSequences',
        icon: 'ri-list-ordered',
        route: '/invoice-sequences',
        permission: INVOICE_PERMISSIONS.sequenceIntegrity,
      },
      {
        label: 'nav.orders',
        icon: 'ri-file-list-3-line',
        route: '/orders',
        permission: ORDER_PERMISSIONS.show,
      },
      {
        label: 'nav.shipments',
        icon: 'ri-truck-line',
        route: '/shipments',
        permission: SHIPMENT_PERMISSIONS.show,
      },
      {
        // The only writable resource in this oversight group (full CRUD, not
        // read-only) — a global carrier-integration registry, not tenant data.
        label: 'nav.shippingProviders',
        icon: 'ri-truck-fill',
        route: '/shipping-providers',
        permission: SHIPPING_PROVIDER_PERMISSIONS.show,
      },
      {
        label: 'nav.refunds',
        icon: 'ri-arrow-go-back-line',
        route: '/refunds',
        permission: REFUND_PERMISSIONS.show,
      },
      {
        label: 'nav.returns',
        icon: 'ri-arrow-go-back-fill',
        route: '/returns',
        permission: RETURN_PERMISSIONS.show,
      },
     
      {
        label: 'nav.inventoryBalances',
        icon: 'ri-stack-line',
        route: '/inventory/balances',
        permission: INVENTORY_PERMISSIONS.show,
      },
     
     
    ],
  },
  {
    // Finance (plan §3.4). Every entry is a leaf gated on the key the server
    // actually enforces for that endpoint — several of these resources grant
    // read, reconcile and act as *independent* keys, so an operator can hold
    // one screen of a feature and not its siblings. Ordered by the plan's own
    // listing: commissions → settlements/payouts → wallet → gift cards →
    // loyalty → pricing configuration.
    label: 'nav.finance',
    icon: 'ri-money-dollar-circle-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.commissions',
        icon: 'ri-percent-line',
        route: '/commissions',
        permission: COMMISSION_PERMISSIONS.show,
      },
      {
        label: 'nav.commissionAdjustments',
        icon: 'ri-edit-2-line',
        route: '/commission-adjustments',
        permission: COMMISSION_PERMISSIONS.show,
      },
      {
        // `commission.report` is granted separately from `commission.show`.
        label: 'nav.commissionReports',
        icon: 'ri-bar-chart-box-line',
        route: '/commissions/reports',
        permission: COMMISSION_PERMISSIONS.report,
      },
      {
        label: 'nav.settlements',
        icon: 'ri-exchange-dollar-line',
        route: '/settlements',
        permission: SETTLEMENT_PERMISSIONS.showAll,
      },
      {
        label: 'nav.payouts',
        icon: 'ri-bank-line',
        route: '/payouts',
        permission: PAYOUT_PERMISSIONS.reconcile,
      },
      {
        label: 'nav.walletOverview',
        icon: 'ri-wallet-3-line',
        route: '/wallet/overview',
        permission: WALLET_PERMISSIONS.overview,
      },
      {
        label: 'nav.walletReconciliation',
        icon: 'ri-scales-3-line',
        route: '/wallet/reconciliation-cases',
        permission: WALLET_PERMISSIONS.reconciliation,
      },
      {
        label: 'nav.giftCardOverview',
        icon: 'ri-gift-line',
        route: '/gift-cards/overview',
        permission: GIFT_CARD_PERMISSIONS.show,
      },
      {
        label: 'nav.giftCardReconciliation',
        icon: 'ri-gift-2-line',
        route: '/gift-cards/reconciliation',
        permission: GIFT_CARD_PERMISSIONS.reconcile,
      },
      {
        label: 'nav.giftCardSecurity',
        icon: 'ri-shield-keyhole-line',
        route: '/gift-cards/security-alerts',
        permission: GIFT_CARD_PERMISSIONS.securityMonitor,
      },
      {
        label: 'nav.loyaltyOverview',
        icon: 'ri-medal-line',
        route: '/loyalty/overview',
        permission: LOYALTY_PERMISSIONS.overview,
      },
      {
        label: 'nav.loyaltyReconciliation',
        icon: 'ri-refresh-line',
        route: '/loyalty/reconciliation',
        permission: LOYALTY_PERMISSIONS.reconcile,
      },
      {
        label: 'nav.loyaltyRiskAlerts',
        icon: 'ri-alarm-warning-line',
        route: '/loyalty/risk-alerts',
        permission: LOYALTY_PERMISSIONS.riskMonitor,
      },
      {
        label: 'nav.priceLists',
        icon: 'ri-price-tag-3-line',
        route: '/price-lists',
        permission: PRICE_LIST_PERMISSIONS.show,
      },
      {
        label: 'nav.userGroups',
        icon: 'ri-group-2-line',
        route: '/user-groups',
        permission: USER_GROUP_PERMISSIONS.show,
      },
    ],
  },
  {
    // Reports (plan §3, analytics). A hub over ten fixed report types behind a
    // single `reports.show` key — a leaf rather than a group, because the type
    // is a route parameter, not ten independently granted screens.
    label: 'nav.reports',
    icon: 'ri-bar-chart-box-line',
    route: '/reports',
    permission: REPORT_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    // Ops. Read-only oversight surfaces plus the two operator tools. No
    // permission on the group itself: each child carries its own key and the
    // sidebar hides a group whose children are all hidden — the `geo`
    // arrangement, for the same reason (these are independent ACL groups).
    label: 'nav.operations',
    icon: 'ri-terminal-box-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.notifications',
        icon: 'ri-notification-3-line',
        route: '/notifications',
        permission: NOTIFICATION_PERMISSIONS.show,
      },
      {
        label: 'nav.webhooks',
        icon: 'ri-webhook-line',
        route: '/webhooks',
        permission: WEBHOOK_PERMISSIONS.show,
      },
      {
        label: 'nav.webhookDeliveries',
        icon: 'ri-send-plane-line',
        route: '/webhooks/deliveries',
        permission: WEBHOOK_PERMISSIONS.show,
      },
      {
        label: 'nav.auditLogs',
        icon: 'ri-history-line',
        route: '/audit-logs',
        permission: AUDIT_LOG_PERMISSIONS.show,
      },
      {
        label: 'nav.searchQueryLog',
        icon: 'ri-search-eye-line',
        route: '/search-query-log',
        permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
      },
      {
        // Any one of the seven export grants that can produce a row is enough;
        // there is no `jobs.*` ACL group to gate on.
        label: 'nav.jobCenter',
        icon: 'ri-loader-4-line',
        route: '/jobs',
        permission: JOB_CENTER_PERMISSIONS,
      },
    ],
  },
  {
    label: 'nav.platform',
    icon: 'ri-apps-2-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.taxes',
        icon: 'ri-percent-line',
        route: '/taxes',
        permission: TAX_PERMISSIONS.show,
      },
      {
        label: 'nav.users',
        icon: 'ri-group-line',
        route: '/users',
        permission: USERS_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.support',
    icon: 'ri-customer-service-2-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.faqCategories',
        icon: 'ri-stack-line',
        route: '/faq-categories',
        permission: FAQ_CATEGORY_PERMISSIONS.show,
      },
      {
        label: 'nav.faqs',
        icon: 'ri-question-answer-line',
        route: '/faqs',
        permission: FAQ_PERMISSIONS.show,
      },
      {
        label: 'nav.supportTickets',
        icon: 'ri-customer-service-2-line',
        route: '/support-tickets',
        permission: SUPPORT_TICKET_PERMISSIONS.show,
      },
      {
        label: 'nav.reviews',
        icon: 'ri-chat-quote-line',
        route: '/reviews',
        permission: REVIEW_PERMISSIONS.show,
      },
      {
        label: 'nav.storefrontSettings',
        icon: 'ri-store-2-line',
        route: '/storefront-settings',
        permission: STOREFRONT_SETTINGS_PERMISSIONS.show,
      },
    ],
  },
  {
    // A sibling group rather than a child of `nav.support`: `SidebarComponent`
    // renders exactly one level of `children` (each child becomes an
    // `<a [routerLink]="child.route">`), so a nested group would emit a dead
    // link with an undefined route. Same reason for `nav.seo` below.
    label: 'nav.cmsModeration',
    icon: 'ri-article-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.cmsPages',
        icon: 'ri-pages-line',
        route: '/cms/pages',
        permission: CMS_PAGE_PERMISSIONS.show,
      },
      {
        label: 'nav.navigationMenus',
        icon: 'ri-menu-2-line',
        route: '/cms/navigation-menus',
        permission: NAVIGATION_MENU_PERMISSIONS.show,
      },
      {
        label: 'nav.contentBlocks',
        icon: 'ri-layout-grid-line',
        route: '/cms/content-blocks',
        permission: CONTENT_BLOCK_PERMISSIONS.show,
      },
    ],
  },
  {
    // No permission on the group itself: `seo.redirects.show` and
    // `seo.meta.show` are independent keys, and the sidebar already hides a
    // group whose children are all filtered out.
    label: 'nav.seo',
    icon: 'ri-seo-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.seoRedirects',
        icon: 'ri-arrow-left-right-line',
        route: '/seo/redirects',
        permission: SEO_PERMISSIONS.redirectsShow,
      },
      {
        label: 'nav.seoMeta',
        icon: 'ri-price-tag-3-line',
        route: '/seo/meta',
        permission: SEO_PERMISSIONS.metaShow,
      },
    ],
  },
  {
    label: 'nav.geo',
    icon: 'ri-earth-line',
    section: MAIN_SECTION,
    // No permission on the group itself: each child carries its own, and the
    // sidebar hides a group whose children are all hidden. Countries, states
    // and cities are three independent ACL groups, so an operator may hold one
    // and not the others.
    children: [
      {
        label: 'nav.countries',
        icon: 'ri-earth-line',
        route: '/geo/countries',
        permission: COUNTRY_PERMISSIONS.show,
      },
      {
        label: 'nav.states',
        icon: 'ri-map-2-line',
        route: '/geo/states',
        permission: STATE_PERMISSIONS.show,
      },
      {
        label: 'nav.cities',
        icon: 'ri-building-2-line',
        route: '/geo/cities',
        permission: CITY_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.configurations',
    icon: 'ri-settings-2-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.currencies',
        icon: 'ri-money-dollar-circle-line',
        route: '/currencies',
        permission: CURRENCY_PERMISSIONS.show,
      },
      {
        label: 'nav.configs',
        icon: 'ri-settings-4-line',
        route: '/configs',
        permission: CONFIG_PERMISSIONS.show,
      },
      {
        label: 'nav.platformSettings',
        icon: 'ri-settings-5-line',
        route: '/platform-settings',
        permission: PLATFORM_SETTINGS_PERMISSIONS.show,
      },
      {
        label: 'nav.featureFlags',
        icon: 'ri-flag-line',
        route: '/feature-flags',
        permission: FEATURE_FLAG_PERMISSIONS.show,
      },
      {
        label: 'nav.tags',
        icon: 'ri-price-tag-3-line',
        route: '/tags',
        permission: TAG_PERMISSIONS.show,
      },
      {
        label: 'nav.colors',
        icon: 'ri-palette-line',
        route: '/colors',
        permission: COLOR_PERMISSIONS.show,
      },
    ],
  },

] as const;
