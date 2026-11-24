import { NavItem } from '@core/models/nav-item.model';
import { SETTINGS_OVERVIEW_PERMISSIONS } from '@features/settings-overview/settings-overview-links';
import { OPERATIONS_PERMISSIONS } from '@features/marketplace-operations/operations.permissions';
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
import { FEATURE_RELEASE_PERMISSIONS } from '@features/feature-releases/feature-release.permissions';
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
import { VENDOR_ROLE_PERMISSIONS } from '@features/vendor-roles/vendor-roles.permissions';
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

/**
 * The six Tagus `.sub-title` headings. The tree used to carry a single `MAIN`
 * heading for fifteen groups, which made the heading mechanism dead weight;
 * these split the 60-odd destinations into scannable domains.
 */
const OVERVIEW_SECTION = 'nav.sections.overview';
const COMMERCE_SECTION = 'nav.sections.commerce';
const FINANCE_SECTION = 'nav.sections.finance';
const PEOPLE_SECTION = 'nav.sections.people';
const CONTENT_SECTION = 'nav.sections.content';
const SYSTEM_SECTION = 'nav.sections.system';

/**
 * Platform-admin primary navigation, grouped by the owning domain entity
 * rather than by verb, and rendered up to three levels deep.
 *
 * Rules this tree follows:
 *
 * - **No group carries its own `permission`.** Every leaf gates itself and
 *   `SidebarComponent.filterItem` drops a group whose descendants all
 *   disappear — several of these resources grant read / reconcile / report as
 *   *independent* ACL keys, so an operator can hold one screen of a feature
 *   and not its siblings.
 * - **A group left with exactly one surviving child is collapsed away** by the
 *   same filter, so a narrow role never walks three chevrons to reach one link.
 * - **Depth 3 is spent only where the data model earns it** — the order
 *   post-purchase chain, the finance liability ledgers, notifications and the
 *   lookup registries. Each extra level costs SCSS in the dark and RTL blocks.
 * - **`exact: true` appears only where a sibling route would be swallowed**
 *   (`/categories` vs `/categories/tree`, `/commissions` vs
 *   `/commissions/reports`, `/notifications` vs its `broadcast`/`inbox`
 *   siblings, `/webhooks` vs `/webhooks/deliveries`). Everywhere else the
 *   default non-exact match lets `/orders/42` highlight Orders.
 * - **Tenant Roles is deliberately absent** — `/tenant-roles` is reached only
 *   through the permission-gated Roles tab in tenant detail
 *   (`features/tenant-roles.md:22-25`).
 */
export const NAV_ITEMS: readonly NavItem[] = [
  // ── Overview ───────────────────────────────────────────────────────────
  {
    id: 'dashboard',
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: 'dashboard.show',
    section: OVERVIEW_SECTION,
  },
  {
    // A hub over ten fixed report types behind a single `reports.show` key —
    // a leaf rather than a group, because the type is a route parameter.
    id: 'reports',
    label: 'nav.reports',
    icon: 'ri-bar-chart-box-line',
    route: '/reports',
    permission: REPORT_PERMISSIONS.show,
    section: OVERVIEW_SECTION,
  },

  {
    id: 'customer-cohorts',
    label: 'cohortReports.title',
    icon: 'ri-bar-chart-box-line',
    route: '/reports/customer-cohorts',
    permission: REPORT_PERMISSIONS.show,
    section: OVERVIEW_SECTION,
  },
  {
    id: 'order-operations',
    label: 'orderOperations.title',
    icon: 'ri-truck-line',
    route: '/reports/order-operations',
    permission: REPORT_PERMISSIONS.show,
    section: OVERVIEW_SECTION,
  },
  {
    id: 'shopping-funnel',
    label: 'shoppingFunnel.title',
    icon: 'ri-filter-line',
    route: '/reports/shopping-funnel',
    permission: REPORT_PERMISSIONS.show,
    section: OVERVIEW_SECTION,
  },

  {
    id: 'merchant-lifecycle',
    label: 'merchantLifecycle.title',
    icon: 'ri-store-2-line',
    route: '/reports/merchant-lifecycle',
    permission: REPORT_PERMISSIONS.show,
    section: OVERVIEW_SECTION,
  },

  // ── Commerce ───────────────────────────────────────────────────────────
  {
    id: 'catalog',
    label: 'nav.catalog',
    icon: 'ri-layout-grid-line',
    section: COMMERCE_SECTION,
    children: [
      {
        id: 'products',
        label: 'nav.products',
        icon: 'ri-shopping-bag-3-line',
        route: '/products',
        permission: PRODUCT_PERMISSIONS.show,
      },
      {
        // Exact: `/categories/tree` is a sibling screen, not a detail page.
        id: 'categories',
        label: 'nav.categories',
        icon: 'ri-node-tree',
        route: '/categories',
        exact: true,
        permission: CATEGORY_PERMISSIONS.show,
      },
      {
        id: 'category-tree',
        label: 'nav.categoryTree',
        icon: 'ri-organization-chart',
        route: '/categories/tree',
        permission: CATEGORY_PERMISSIONS.show,
      },
      {
        id: 'brands',
        label: 'nav.brands',
        icon: 'ri-award-line',
        route: '/brands',
        permission: BRAND_PERMISSIONS.show,
      },
      {
        id: 'inventory-balances',
        label: 'nav.inventoryBalances',
        icon: 'ri-stack-line',
        route: '/inventory/balances',
        permission: INVENTORY_PERMISSIONS.show,
      },
    ],
  },
  {
    // Promotional surfaces — what changes the price a shopper sees.
    id: 'merchandising',
    label: 'nav.merchandising',
    icon: 'ri-megaphone-line',
    section: COMMERCE_SECTION,
    children: [
      {
        id: 'coupons',
        label: 'nav.coupons',
        icon: 'ri-ticket-2-line',
        route: '/coupons',
        permission: COUPON_PERMISSIONS.show,
      },
      {
        id: 'flash-sales',
        label: 'nav.flashSales',
        icon: 'ri-flashlight-line',
        route: '/flash-sales',
        permission: FLASH_SALE_PERMISSIONS.show,
      },
      {
        id: 'banners',
        label: 'nav.banners',
        icon: 'ri-image-line',
        route: '/banners',
        permission: BANNER_PERMISSIONS.show,
      },
      {
        id: 'price-lists',
        label: 'nav.priceLists',
        icon: 'ri-price-tag-3-line',
        route: '/price-lists',
        permission: PRICE_LIST_PERMISSIONS.show,
      },
    ],
  },
  {
    // The order and everything that hangs off it. Shipments, returns,
    // invoices, payments and refunds all expose `''` + `:id` and are all
    // registered as related tabs of the order-adjacent detail pages
    // (`features/relationships/related-detail-tabs.ts`) — one domain, split
    // into what left the warehouse vs what moved money.
    id: 'orders',
    label: 'nav.orders',
    icon: 'ri-shopping-cart-2-line',
    section: COMMERCE_SECTION,
    children: [
      {
        id: 'orders-list',
        label: 'nav.allOrders',
        icon: 'ri-file-list-3-line',
        route: '/orders',
        permission: ORDER_PERMISSIONS.show,
      },
      {
        id: 'fulfilment',
        label: 'nav.fulfilment',
        icon: 'ri-truck-line',
        children: [
          {
            id: 'shipments',
            label: 'nav.shipments',
            icon: 'ri-truck-line',
            route: '/shipments',
            permission: SHIPMENT_PERMISSIONS.show,
          },
          {
            id: 'returns',
            label: 'nav.returns',
            icon: 'ri-arrow-go-back-fill',
            route: '/returns',
            permission: RETURN_PERMISSIONS.show,
          },
        ],
      },
      {
        id: 'billing',
        label: 'nav.billing',
        icon: 'ri-bill-line',
        children: [
          {
            id: 'invoices',
            label: 'nav.invoices',
            icon: 'ri-bill-line',
            route: '/invoices',
            permission: INVOICE_PERMISSIONS.show,
          },
          {
            id: 'payments',
            label: 'nav.payments',
            icon: 'ri-bank-card-line',
            route: '/payments',
            permission: PAYMENT_PERMISSIONS.show,
          },
          {
            id: 'refunds',
            label: 'nav.refunds',
            icon: 'ri-arrow-go-back-line',
            route: '/refunds',
            permission: REFUND_PERMISSIONS.show,
          },
          {
            // Gated on the numbering audit grant, not `invoices.show`: an
            // admin may hold the audit without the invoice list.
            id: 'invoice-sequences',
            label: 'nav.invoiceSequences',
            icon: 'ri-list-ordered',
            route: '/invoice-sequences',
            permission: INVOICE_PERMISSIONS.sequenceIntegrity,
          },
        ],
      },
    ],
  },

  // ── Finance ────────────────────────────────────────────────────────────
  {
    // Each L2 mirrors one route file with an overview / reconciliation /
    // alerts shape, turning an undifferentiated fifteen-item list into five
    // sub-groups of two to three.
    id: 'finance',
    label: 'nav.finance',
    icon: 'ri-money-dollar-circle-line',
    section: FINANCE_SECTION,
    children: [
      {
        id: 'commissions',
        label: 'nav.commissions',
        icon: 'ri-percent-line',
        children: [
          {
            // Exact: `/commissions/reports` is a sibling screen behind its own
            // grant, not a detail page of this list.
            id: 'commissions-list',
            label: 'nav.commissions',
            icon: 'ri-percent-line',
            route: '/commissions',
            exact: true,
            permission: COMMISSION_PERMISSIONS.show,
          },
          {
            id: 'commission-adjustments',
            label: 'nav.commissionAdjustments',
            icon: 'ri-edit-2-line',
            route: '/commission-adjustments',
            permission: COMMISSION_PERMISSIONS.show,
          },
          {
            // `commission.report` is granted separately from `commission.show`.
            id: 'commission-reports',
            label: 'nav.commissionReports',
            icon: 'ri-bar-chart-box-line',
            route: '/commissions/reports',
            permission: COMMISSION_PERMISSIONS.report,
          },
        ],
      },
      {
        id: 'settlements',
        label: 'nav.settlementsGroup',
        icon: 'ri-exchange-dollar-line',
        children: [
          {
            id: 'settlements-list',
            label: 'nav.settlements',
            icon: 'ri-exchange-dollar-line',
            route: '/settlements',
            permission: SETTLEMENT_PERMISSIONS.showAll,
          },
          {
            id: 'payouts',
            label: 'nav.payouts',
            icon: 'ri-bank-line',
            route: '/payouts',
            permission: PAYOUT_PERMISSIONS.reconcile,
          },
        ],
      },
      {
        id: 'wallet',
        label: 'nav.wallet',
        icon: 'ri-wallet-3-line',
        children: [
          {
            id: 'wallet-overview',
            label: 'nav.walletOverview',
            icon: 'ri-wallet-3-line',
            route: '/wallet/overview',
            permission: WALLET_PERMISSIONS.overview,
          },
          {
            id: 'wallet-reconciliation',
            label: 'nav.walletReconciliation',
            icon: 'ri-scales-3-line',
            route: '/wallet/reconciliation-cases',
            permission: WALLET_PERMISSIONS.reconciliation,
          },
        ],
      },
      {
        id: 'gift-cards',
        label: 'nav.giftCards',
        icon: 'ri-gift-line',
        children: [
          {
            id: 'gift-card-overview',
            label: 'nav.giftCardOverview',
            icon: 'ri-gift-line',
            route: '/gift-cards/overview',
            permission: GIFT_CARD_PERMISSIONS.show,
          },
          {
            id: 'gift-card-reconciliation',
            label: 'nav.giftCardReconciliation',
            icon: 'ri-gift-2-line',
            route: '/gift-cards/reconciliation',
            permission: GIFT_CARD_PERMISSIONS.reconcile,
          },
          {
            id: 'gift-card-security',
            label: 'nav.giftCardSecurity',
            icon: 'ri-shield-keyhole-line',
            route: '/gift-cards/security-alerts',
            permission: GIFT_CARD_PERMISSIONS.securityMonitor,
          },
        ],
      },
      {
        id: 'loyalty',
        label: 'nav.loyalty',
        icon: 'ri-medal-line',
        children: [
          {
            id: 'loyalty-overview',
            label: 'nav.loyaltyOverview',
            icon: 'ri-medal-line',
            route: '/loyalty/overview',
            permission: LOYALTY_PERMISSIONS.overview,
          },
          {
            id: 'loyalty-reconciliation',
            label: 'nav.loyaltyReconciliation',
            icon: 'ri-refresh-line',
            route: '/loyalty/reconciliation',
            permission: LOYALTY_PERMISSIONS.reconcile,
          },
          {
            id: 'loyalty-risk-alerts',
            label: 'nav.loyaltyRiskAlerts',
            icon: 'ri-alarm-warning-line',
            route: '/loyalty/risk-alerts',
            permission: LOYALTY_PERMISSIONS.riskMonitor,
          },
        ],
      },
    ],
  },

  // ── People & partners ──────────────────────────────────────────────────
  {
    // The shopper entity: the account, the segment it belongs to and what it
    // wrote. `user-groups` used to sit in Finance purely because price lists
    // reference it.
    id: 'customers',
    label: 'nav.customers',
    icon: 'ri-group-line',
    section: PEOPLE_SECTION,
    children: [
      {
        id: 'users',
        label: 'nav.users',
        icon: 'ri-user-3-line',
        route: '/users',
        permission: USERS_PERMISSIONS.show,
      },
      {
        id: 'user-groups',
        label: 'nav.userGroups',
        icon: 'ri-group-2-line',
        route: '/user-groups',
        permission: USER_GROUP_PERMISSIONS.show,
      },
      {
        id: 'reviews',
        label: 'nav.reviews',
        icon: 'ri-chat-quote-line',
        route: '/reviews',
        permission: REVIEW_PERMISSIONS.show,
      },
    ],
  },
  {
    id: 'tenancy',
    label: 'nav.tenancy',
    icon: 'ri-building-line',
    section: PEOPLE_SECTION,
    children: [
      {
        id: 'tenants',
        label: 'nav.tenants',
        icon: 'ri-store-2-line',
        route: '/tenants',
        permission: TENANT_PERMISSIONS.show,
      },
      {
        id: 'tenant-branches',
        label: 'nav.branches',
        icon: 'ri-map-pin-line',
        route: '/tenant-branches',
        permission: TENANT_BRANCH_PERMISSIONS.show,
      },
      {
        id: 'tenant-admins',
        label: 'nav.tenantAdmins',
        icon: 'ri-user-star-line',
        route: '/tenant-admins',
        permission: TENANT_ADMIN_PERMISSIONS.show,
      },
    ],
  },
  {
    id: 'marketplace',
    label: 'nav.marketplace',
    icon: 'ri-store-3-line',
    section: PEOPLE_SECTION,
    children: [
      {
        id: 'discovery',
        label: 'nav.discovery',
        icon: 'ri-store-3-line',
        route: '/discovery',
        permission: 'discovery.review',
      },
      {
        id: 'marketplace-operations',
        label: 'operations.title',
        icon: 'ri-briefcase-line',
        route: '/marketplace-operations',
        permission: OPERATIONS_PERMISSIONS.show,
      },
      {
        id: 'vendors',
        label: 'nav.vendors',
        icon: 'ri-store-3-line',
        route: '/vendors',
        permission: VENDOR_PERMISSIONS.show,
      },
      {
        id: 'vendor-admins',
        label: 'nav.vendorAdmins',
        icon: 'ri-user-star-line',
        route: '/vendor-admins',
        permission: VENDOR_ADMIN_PERMISSIONS.show,
      },
      {
        // Routed and permission-gated since `app.routes.ts` gained
        // `/vendor-roles`, but never linked. Unlike tenant roles there is no
        // parent detail tab that mounts the list, so the sidebar is the only
        // way in.
        id: 'vendor-roles',
        label: 'nav.vendorRoles',
        icon: 'ri-shield-user-line',
        route: '/vendor-roles',
        permission: VENDOR_ROLE_PERMISSIONS.show,
      },
      {
        id: 'tenant-vendors',
        label: 'nav.tenantVendors',
        icon: 'ri-links-line',
        route: '/tenant-vendors',
        permission: TENANT_VENDOR_PERMISSIONS.show,
      },
    ],
  },

  // ── Content & support ──────────────────────────────────────────────────
  {
    id: 'cms',
    label: 'nav.cmsModeration',
    icon: 'ri-article-line',
    section: CONTENT_SECTION,
    children: [
      {
        id: 'cms-pages',
        label: 'nav.cmsPages',
        icon: 'ri-pages-line',
        route: '/cms/pages',
        permission: CMS_PAGE_PERMISSIONS.show,
      },
      {
        id: 'cms-content-blocks',
        label: 'nav.contentBlocks',
        icon: 'ri-layout-grid-line',
        route: '/cms/content-blocks',
        permission: CONTENT_BLOCK_PERMISSIONS.show,
      },
      {
        id: 'cms-navigation-menus',
        label: 'nav.navigationMenus',
        icon: 'ri-menu-2-line',
        route: '/cms/navigation-menus',
        permission: NAVIGATION_MENU_PERMISSIONS.show,
      },
    ],
  },
  {
    // `seo.redirects.show` and `seo.meta.show` are independent keys, so the
    // group stays ungated and each child filters itself.
    id: 'seo',
    label: 'nav.seo',
    icon: 'ri-seo-line',
    section: CONTENT_SECTION,
    children: [
      {
        id: 'seo-redirects',
        label: 'nav.seoRedirects',
        icon: 'ri-arrow-left-right-line',
        route: '/seo/redirects',
        permission: SEO_PERMISSIONS.redirectsShow,
      },
      {
        id: 'seo-meta',
        label: 'nav.seoMeta',
        icon: 'ri-price-tag-3-line',
        route: '/seo/meta',
        permission: SEO_PERMISSIONS.metaShow,
      },
    ],
  },
  {
    id: 'support',
    label: 'nav.support',
    icon: 'ri-customer-service-2-line',
    section: CONTENT_SECTION,
    children: [
      {
        id: 'support-tickets',
        label: 'nav.supportTickets',
        icon: 'ri-customer-service-2-line',
        route: '/support-tickets',
        permission: SUPPORT_TICKET_PERMISSIONS.show,
      },
      {
        id: 'faqs',
        label: 'nav.faqs',
        icon: 'ri-question-answer-line',
        route: '/faqs',
        permission: FAQ_PERMISSIONS.show,
      },
      {
        id: 'faq-categories',
        label: 'nav.faqCategories',
        icon: 'ri-stack-line',
        route: '/faq-categories',
        permission: FAQ_CATEGORY_PERMISSIONS.show,
      },
    ],
  },

  // ── System ─────────────────────────────────────────────────────────────
  {
    id: 'operations',
    label: 'nav.operations',
    icon: 'ri-terminal-box-line',
    section: SYSTEM_SECTION,
    children: [
      {
        id: 'notifications',
        label: 'nav.notificationsGroup',
        icon: 'ri-notification-3-line',
        children: [
          {
            // Exact: `broadcast` and `inbox` are sibling screens declared above
            // `:id` in `notifications.routes.ts`.
            id: 'notifications-list',
            label: 'nav.notifications',
            icon: 'ri-notification-3-line',
            route: '/notifications',
            exact: true,
            permission: NOTIFICATION_PERMISSIONS.show,
          },
          {
            id: 'notifications-campaigns',
            label: 'notifications.campaign.history',
            icon: 'ri-calendar-schedule-line',
            route: '/notifications/campaigns',
            permission: 'notification-campaigns.show',
          },
          {
            id: 'notifications-broadcast',
            label: 'nav.notificationBroadcast',
            icon: 'ri-broadcast-line',
            route: '/notifications/broadcast',
            permission: [NOTIFICATION_PERMISSIONS.send, 'notification-campaigns.manage'],
          },
          {
            // Deliberately ungated: `GET /me/notifications` is absent from
            // every `->only([...])` in the controller constructor, so it is
            // authenticated-only. Never gate an operator's own inbox.
            id: 'notifications-inbox',
            label: 'nav.notificationInbox',
            icon: 'ri-inbox-line',
            route: '/notifications/inbox',
          },
        ],
      },
      {
        // Exact: `/webhooks/deliveries` is a sibling list, not a detail page.
        id: 'webhooks',
        label: 'nav.webhooks',
        icon: 'ri-webhook-line',
        route: '/webhooks',
        exact: true,
        permission: WEBHOOK_PERMISSIONS.show,
      },
      {
        id: 'webhook-deliveries',
        label: 'nav.webhookDeliveries',
        icon: 'ri-send-plane-line',
        route: '/webhooks/deliveries',
        permission: WEBHOOK_PERMISSIONS.show,
      },
      {
        // Any one of the seven export grants that can produce a row is enough;
        // there is no `jobs.*` ACL group to gate on.
        id: 'jobs',
        label: 'nav.jobCenter',
        icon: 'ri-loader-4-line',
        route: '/jobs',
        permission: JOB_CENTER_PERMISSIONS,
      },
      {
        id: 'audit-logs',
        label: 'nav.auditLogs',
        icon: 'ri-history-line',
        route: '/audit-logs',
        permission: AUDIT_LOG_PERMISSIONS.show,
      },
      {
        id: 'search-query-log',
        label: 'nav.searchQueryLog',
        icon: 'ri-search-eye-line',
        route: '/search-query-log',
        permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
      },
    ],
  },
  {
    id: 'configurations',
    label: 'nav.configurations',
    icon: 'ri-settings-2-line',
    section: SYSTEM_SECTION,
    children: [
      {
        id: 'settings-overview',
        label: 'settingsOverview.title',
        icon: 'ri-settings-2-line',
        route: '/settings-overview',
        permission: SETTINGS_OVERVIEW_PERMISSIONS,
      },
      {
        id: 'platform-settings',
        label: 'nav.platformSettings',
        icon: 'ri-settings-5-line',
        route: '/platform-settings',
        permission: PLATFORM_SETTINGS_PERMISSIONS.show,
      },
      {
        id: 'storefront-settings',
        label: 'nav.storefrontSettings',
        icon: 'ri-store-2-line',
        route: '/storefront-settings',
        permission: STOREFRONT_SETTINGS_PERMISSIONS.show,
      },
      {
        id: 'configs',
        label: 'nav.configs',
        icon: 'ri-settings-4-line',
        route: '/configs',
        permission: CONFIG_PERMISSIONS.show,
      },
      {
        id: 'feature-releases',
        label: 'nav.featureReleases',
        icon: 'ri-flag-line',
        route: '/feature-releases',
        permission: FEATURE_RELEASE_PERMISSIONS.show,
      },
      {
        id: 'feature-flags',
        label: 'nav.featureFlags',
        icon: 'ri-archive-line',
        route: '/feature-flags',
        permission: FEATURE_FLAG_PERMISSIONS.show,
      },
      {
        id: 'taxes',
        label: 'nav.taxes',
        icon: 'ri-percent-line',
        route: '/taxes',
        permission: TAX_PERMISSIONS.show,
      },
      {
        id: 'currencies',
        label: 'nav.currencies',
        icon: 'ri-money-dollar-circle-line',
        route: '/currencies',
        permission: CURRENCY_PERMISSIONS.show,
      },
      {
        // A global carrier-integration registry with full CRUD — configuration,
        // not the read-only shipment oversight it used to sit beside.
        id: 'shipping-providers',
        label: 'nav.shippingProviders',
        icon: 'ri-truck-fill',
        route: '/shipping-providers',
        permission: SHIPPING_PROVIDER_PERMISSIONS.show,
      },
      {
        // Pure lookup registries, each its own ACL group. Nesting them keeps
        // Configuration to eight visible rows instead of twelve.
        id: 'reference-data',
        label: 'nav.referenceData',
        icon: 'ri-database-2-line',
        children: [
          {
            id: 'tags',
            label: 'nav.tags',
            icon: 'ri-price-tag-3-line',
            route: '/tags',
            permission: TAG_PERMISSIONS.show,
          },
          {
            id: 'colors',
            label: 'nav.colors',
            icon: 'ri-palette-line',
            route: '/colors',
            permission: COLOR_PERMISSIONS.show,
          },
          {
            id: 'geo-countries',
            label: 'nav.countries',
            icon: 'ri-earth-line',
            route: '/geo/countries',
            permission: COUNTRY_PERMISSIONS.show,
          },
          {
            id: 'geo-states',
            label: 'nav.states',
            icon: 'ri-map-2-line',
            route: '/geo/states',
            permission: STATE_PERMISSIONS.show,
          },
          {
            id: 'geo-cities',
            label: 'nav.cities',
            icon: 'ri-building-2-line',
            route: '/geo/cities',
            permission: CITY_PERMISSIONS.show,
          },
        ],
      },
    ],
  },
  {
    id: 'administration',
    label: 'nav.administration',
    icon: 'ri-shield-user-line',
    section: SYSTEM_SECTION,
    children: [
      {
        id: 'subscription-plans',
        label: 'billingOps.plansTitle',
        icon: 'ri-bank-card-line',
        route: '/subscription-plans',
        permission: 'subscriptions.show',
      },
      {
        id: 'merchant-applications',
        label: 'billingOps.applicationsTitle',
        icon: 'ri-store-2-line',
        route: '/merchant-applications',
        permission: 'merchant-applications.show',
      },
      {
        id: 'subscription',
        label: 'billing.title',
        icon: 'ri-bank-card-line',
        route: '/subscription',
        permission: 'subscriptions.show',
      },
      {
        id: 'roles',
        label: 'nav.roles',
        icon: 'ri-user-settings-line',
        route: '/roles',
        permission: ROLE_PERMISSIONS.show,
      },
      {
        id: 'admins',
        label: 'nav.admins',
        icon: 'ri-admin-line',
        route: '/admins',
        permission: ADMIN_PERMISSIONS.show,
      },
    ],
  },
] as const;
