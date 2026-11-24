import { loadDashboardStyles } from '@layout/dashboard-layout/dashboard-styles.resolver';
import { Routes } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';
import { devToolsGuard } from '@core/guards/dev-tools.guard';
import { permissionGuard } from '@core/guards/permission.guard';
import { SETTINGS_OVERVIEW_PERMISSIONS } from '@features/settings-overview/settings-overview-links';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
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
import { FEATURE_FLAG_PERMISSIONS } from '@features/feature-flags/feature-flags.permissions';
import { FEATURE_RELEASE_PERMISSIONS } from '@features/feature-releases/feature-release.permissions';
import { FAQ_CATEGORY_PERMISSIONS } from '@features/faqs/faq-categories.permissions';
import { FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { GEO_SHOW_PERMISSIONS } from '@features/geo/geo.permissions';
import { GIFT_CARD_SHOW_PERMISSIONS } from '@features/gift-cards/gift-cards.permissions';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import {
  PAYOUT_PERMISSIONS,
  SETTLEMENT_PERMISSIONS,
} from '@features/settlements/settlements.permissions';
import { WALLET_PERMISSIONS } from '@features/wallet/wallet.permissions';
import { LOYALTY_PERMISSIONS } from '@features/loyalty/loyalty.permissions';
import { PRICE_LIST_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { USER_GROUP_PERMISSIONS } from '@features/user-groups/user-groups.permissions';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import { REFUND_PERMISSIONS } from '@features/refunds/refunds.permissions';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import { SHIPMENT_PERMISSIONS } from '@features/shipments/shipments.permissions';
import { SHIPPING_PROVIDER_PERMISSIONS } from '@features/shipping-providers/shipping-providers.permissions';
import { PLATFORM_SETTINGS_PERMISSIONS } from '@features/platform-settings/platform-settings.permissions';
import { ROLE_PERMISSIONS } from '@features/roles/roles.permissions';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_ROLE_PERMISSIONS } from '@features/tenant-roles/tenant-roles.permissions';
import { TENANT_VENDOR_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { TENANT_PERMISSIONS } from '@features/tenants/tenants.permissions';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { VENDOR_ADMIN_PERMISSIONS } from '@features/vendor-admins/vendor-admins.permissions';
import { VENDOR_ROLE_PERMISSIONS } from '@features/vendor-roles/vendor-roles.permissions';
import { VENDOR_PERMISSIONS } from '@features/vendors/vendors.permissions';
import { AUDIT_LOG_PERMISSIONS } from '@features/audit-logs/audit-logs.permissions';
import { SEARCH_QUERY_LOG_PERMISSIONS } from '@features/search-query-log/search-query-log.permissions';
import { WEBHOOK_PERMISSIONS } from '@features/webhooks/webhooks.permissions';
import { REPORT_PERMISSIONS } from '@features/reports/reports.permissions';
import { JOB_CENTER_PERMISSIONS } from '@features/jobs/jobs.permissions';
import { SUPPORT_TICKET_PERMISSIONS } from '@features/support-tickets/support-tickets.permissions';
import { CMS_MODERATION_PERMISSIONS } from '@features/cms-moderation/cms-moderation.permissions';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import { STOREFRONT_SETTINGS_PERMISSIONS } from '@features/storefront-settings/storefront-settings.permissions';

export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('@features/auth/auth.routes').then((module) => module.authRoutes),
  },
  {
    path: '',
    canMatch: [authGuard],
    resolve: { dashboardStyles: loadDashboardStyles },
    loadComponent: () =>
      import('@layout/dashboard-layout/dashboard-layout.component').then(
        (module) => module.DashboardLayoutComponent,
      ),
    children: [
      {
        path: 'fulfillment/orders/:id',
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('@features/fulfillment/packing-page.component').then(
            (m) => m.PackingPageComponent,
          ),
        data: {
          permission: SHIPMENT_PERMISSIONS.show,
          title: 'packing.title',
          breadcrumb: 'packing.title',
        },
      },
      {
        path: 'discovery',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/discovery/discovery.component').then((m) => m.DiscoveryComponent),
        data: {
          permission: 'discovery.review',
          title: 'nav.discovery',
          breadcrumb: 'nav.discovery',
        },
      },
      {
        path: 'marketplace-operations',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/marketplace-operations/operations.routes').then(
            (module) => module.operationsRoutes,
          ),
        data: {
          permission: OPERATIONS_PERMISSIONS.show,
          title: 'operations.title',
          breadcrumb: 'operations.title',
        },
      },
      {
        path: 'subscription-plans',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/billing/plans.component').then((m) => m.PlansComponent),
        data: {
          permission: 'subscriptions.show',
          title: 'billingOps.plansTitle',
          breadcrumb: 'billingOps.plansTitle',
        },
      },
      {
        path: 'merchant-applications',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/billing/applications.component').then((m) => m.ApplicationsComponent),
        data: {
          permission: 'merchant-applications.show',
          title: 'billingOps.applicationsTitle',
          breadcrumb: 'billingOps.applicationsTitle',
        },
      },
      {
        path: 'subscription',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/billing/billing.component').then((m) => m.BillingComponent),
        data: {
          permission: 'subscriptions.show',
          title: 'billing.title',
          breadcrumb: 'billing.title',
        },
      },
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('@features/dashboard/dashboard.component').then(
            (module) => module.DashboardComponent,
          ),
        data: { title: 'page.dashboard.title', breadcrumb: 'page.dashboard.title' },
      },
      {
        path: 'profile',
        loadChildren: () =>
          import('@features/profile/profile.routes').then((module) => module.profileRoutes),
      },
      {
        path: 'roles',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/roles/roles.routes').then((module) => module.rolesRoutes),
        data: {
          permission: ROLE_PERMISSIONS.show,
          title: 'roles.title',
          breadcrumb: 'roles.title',
        },
      },
      {
        path: 'admins',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/admins/admins.routes').then((module) => module.adminsRoutes),
        data: {
          permission: ADMIN_PERMISSIONS.show,
          title: 'admins.title',
          breadcrumb: 'admins.title',
        },
      },
      {
        path: 'tenants',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenants/tenants.routes').then((module) => module.tenantsRoutes),
        data: {
          permission: TENANT_PERMISSIONS.show,
          title: 'tenants.title',
          breadcrumb: 'tenants.title',
        },
      },
      {
        path: 'tenant-branches',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenant-branches/tenant-branches.routes').then(
            (module) => module.tenantBranchesRoutes,
          ),
        data: {
          permission: TENANT_BRANCH_PERMISSIONS.show,
          title: 'tenantBranches.title',
          breadcrumb: 'tenantBranches.title',
        },
      },
      {
        path: 'geo',
        canMatch: [permissionGuard],
        loadChildren: () => import('@features/geo/geo.routes').then((module) => module.geoRoutes),
        data: {
          // Any one of the three is enough to enter: countries, states and
          // cities are independent ACL groups, and an operator granted only
          // `cities.show` must still reach /geo/cities. The child routes each
          // enforce their own key.
          permission: GEO_SHOW_PERMISSIONS,
          title: 'geo.title',
          breadcrumb: 'geo.title',
        },
      },
      {
        path: 'currencies',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/currencies/currencies.routes').then((module) => module.currencyRoutes),
        data: {
          permission: CURRENCY_PERMISSIONS.show,
          title: 'currencies.title',
          breadcrumb: 'currencies.title',
        },
      },
      {
        path: 'settings-overview',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/settings-overview/settings-overview.component').then(
            (module) => module.SettingsOverviewComponent,
          ),
        data: {
          permission: SETTINGS_OVERVIEW_PERMISSIONS,
          title: 'settingsOverview.title',
          breadcrumb: 'settingsOverview.title',
        },
      },
      {
        path: 'configs',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/core/core.routes').then((module) => module.configsRoutes),
        data: {
          permission: CONFIG_PERMISSIONS.show,
          title: 'configs.title',
          breadcrumb: 'configs.title',
        },
      },
      {
        path: 'tags',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/core/core.routes').then((module) => module.tagsRoutes),
        data: {
          permission: TAG_PERMISSIONS.show,
          title: 'tags.title',
          breadcrumb: 'tags.title',
        },
      },
      {
        path: 'colors',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/core/core.routes').then((module) => module.colorsRoutes),
        data: {
          permission: COLOR_PERMISSIONS.show,
          title: 'colors.title',
          breadcrumb: 'colors.title',
        },
      },
      {
        path: 'platform-settings',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/platform-settings/platform-settings.routes').then(
            (module) => module.platformSettingsRoutes,
          ),
        data: {
          permission: PLATFORM_SETTINGS_PERMISSIONS.show,
          title: 'platformSettings.title',
          breadcrumb: 'platformSettings.title',
        },
      },
      {
        path: 'feature-releases',
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('@features/feature-releases/feature-releases-page.component').then(
            (module) => module.FeatureReleasesPageComponent,
          ),
        data: {
          permission: FEATURE_RELEASE_PERMISSIONS.show,
          title: 'featureReleases.title',
          breadcrumb: 'featureReleases.title',
        },
      },
      {
        path: 'feature-flags',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/feature-flags/feature-flags.routes').then(
            (module) => module.featureFlagsRoutes,
          ),
        data: {
          permission: FEATURE_FLAG_PERMISSIONS.show,
          title: 'featureFlags.title',
          breadcrumb: 'featureFlags.title',
        },
      },

      {
        path: 'coupons',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/coupons/coupons.routes').then((module) => module.couponsRoutes),
        data: {
          permission: COUPON_PERMISSIONS.show,
          title: 'coupons.title',
          breadcrumb: 'coupons.title',
        },
      },
      {
        path: 'orders',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/orders/orders.routes').then((module) => module.ordersRoutes),
        data: {
          permission: ORDER_PERMISSIONS.show,
          title: 'orders.title',
          breadcrumb: 'orders.title',
        },
      },
      {
        path: 'invoices',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/invoices/invoices.routes').then((module) => module.invoicesRoutes),
        data: {
          permission: INVOICE_PERMISSIONS.show,
          title: 'invoices.title',
          breadcrumb: 'invoices.title',
        },
      },
      {
        // Sibling of `invoices`, not a child: the numbering-integrity report is
        // gated on `invoices.export`, so nesting it would additionally demand
        // `invoices.show`. Mirrors the backend path `/invoice-sequences/integrity`.
        path: 'invoice-sequences',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/invoices/invoices.routes').then(
            (module) => module.invoiceSequencesRoutes,
          ),
        data: {
          permission: INVOICE_PERMISSIONS.sequenceIntegrity,
          title: 'invoices.sequences.title',
          breadcrumb: 'invoices.sequences.title',
        },
      },
      {
        path: 'payments',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/payments/payments.routes').then((module) => module.paymentsRoutes),
        data: {
          permission: PAYMENT_PERMISSIONS.show,
          title: 'payments.title',
          breadcrumb: 'payments.title',
        },
      },
      {
        path: 'commissions',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/commissions/commissions.routes').then(
            (module) => module.commissionRoutes,
          ),
        data: {
          // `commission.report` guards the reports child on its own; holding
          // either key is enough to enter the ledger area.
          permission: [COMMISSION_PERMISSIONS.show, COMMISSION_PERMISSIONS.report],
          title: 'commissions.title',
          breadcrumb: 'commissions.title',
        },
      },
      {
        // Sibling of `commissions`, not a child: adjustments are a separate
        // backend resource (`/commission-adjustments`) and `:id` on the ledger
        // would otherwise swallow the path.
        path: 'commission-adjustments',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/commissions/commissions.routes').then(
            (module) => module.commissionAdjustmentRoutes,
          ),
        data: {
          permission: COMMISSION_PERMISSIONS.show,
          title: 'commissions.adjustments.title',
          breadcrumb: 'commissions.adjustments.title',
        },
      },
      {
        path: 'settlements',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/settlements/settlements.routes').then(
            (module) => module.settlementsRoutes,
          ),
        data: {
          permission: SETTLEMENT_PERMISSIONS.showAll,
          title: 'settlements.title',
          breadcrumb: 'settlements.title',
        },
      },
      {
        // The payout list is gated on `payouts.reconcile` — `payouts.show-all`
        // is registered in the ACL but no admin route enforces it.
        path: 'payouts',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/settlements/settlements.routes').then((module) => module.payoutsRoutes),
        data: {
          permission: PAYOUT_PERMISSIONS.reconcile,
          // Payouts own a top-level `payouts.*` copy namespace; they share a
          // feature folder with settlements, not a translation prefix.
          title: 'payouts.title',
          breadcrumb: 'payouts.title',
        },
      },
      {
        path: 'wallet',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/wallet/wallet.routes').then((module) => module.walletRoutes),
        data: {
          permission: [WALLET_PERMISSIONS.overview, WALLET_PERMISSIONS.reconciliation],
          title: 'wallet.title',
          breadcrumb: 'wallet.title',
        },
      },
      {
        // Three independently granted keys, like `geo` and `gift-cards`.
        path: 'loyalty',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/loyalty/loyalty.routes').then((module) => module.loyaltyRoutes),
        data: {
          permission: [
            LOYALTY_PERMISSIONS.overview,
            LOYALTY_PERMISSIONS.reconcile,
            LOYALTY_PERMISSIONS.riskMonitor,
          ],
          title: 'loyalty.title',
          breadcrumb: 'loyalty.title',
        },
      },
      {
        // Three sibling report screens, each gated on its own independently
        // granted ACL key — so the parent accepts any one of the three and the
        // children enforce the specific key, the same arrangement as `geo`.
        path: 'gift-cards',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/gift-cards/gift-cards.routes').then((module) => module.giftCardsRoutes),
        data: {
          permission: GIFT_CARD_SHOW_PERMISSIONS,
          title: 'giftCards.title',
          breadcrumb: 'giftCards.title',
        },
      },
      {
        path: 'price-lists',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/price-lists/price-lists.routes').then(
            (module) => module.priceListsRoutes,
          ),
        data: {
          permission: PRICE_LIST_PERMISSIONS.show,
          title: 'priceLists.title',
          breadcrumb: 'priceLists.title',
        },
      },
      {
        path: 'user-groups',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/user-groups/user-groups.routes').then(
            (module) => module.userGroupsRoutes,
          ),
        data: {
          permission: USER_GROUP_PERMISSIONS.show,
          title: 'userGroups.title',
          breadcrumb: 'userGroups.title',
        },
      },
      {
        path: 'refunds',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/refunds/refunds.routes').then((module) => module.refundsRoutes),
        data: {
          permission: REFUND_PERMISSIONS.show,
          title: 'refunds.title',
          breadcrumb: 'refunds.title',
        },
      },
      {
        path: 'returns',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/returns/returns.routes').then((module) => module.returnsRoutes),
        data: {
          permission: RETURN_PERMISSIONS.show,
          title: 'returns.title',
          breadcrumb: 'returns.title',
        },
      },
      {
        path: 'shipments',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipments/shipments.routes').then((module) => module.shipmentsRoutes),
        data: {
          permission: SHIPMENT_PERMISSIONS.show,
          title: 'shipments.title',
          breadcrumb: 'shipments.title',
        },
      },
      {
        path: 'shipping-providers',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipping-providers/shipping-providers.routes').then(
            (module) => module.shippingProvidersRoutes,
          ),
        data: {
          permission: SHIPPING_PROVIDER_PERMISSIONS.show,
          title: 'shippingProviders.title',
          breadcrumb: 'shippingProviders.title',
        },
      },
      {
        path: 'inventory/balances',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/inventory/inventory.routes').then((module) => module.inventoryRoutes),
        data: {
          permission: INVENTORY_PERMISSIONS.show,
          title: 'inventoryBalances.title',
          breadcrumb: 'inventoryBalances.title',
        },
      },
      {
        path: 'banners',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/banners/banners.routes').then((module) => module.bannersRoutes),
        data: {
          permission: BANNER_PERMISSIONS.show,
          title: 'banners.title',
          breadcrumb: 'banners.title',
        },
      },
      {
        path: 'flash-sales',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/flash-sales/flash-sales.routes').then(
            (module) => module.flashSalesRoutes,
          ),
        data: {
          permission: FLASH_SALE_PERMISSIONS.show,
          title: 'flashSales.title',
          breadcrumb: 'flashSales.title',
        },
      },
      {
        path: 'taxes',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/taxes/taxes.routes').then((module) => module.taxRoutes),
        data: {
          permission: TAX_PERMISSIONS.show,
          title: 'taxes.title',
          breadcrumb: 'taxes.title',
        },
      },
      {
        path: 'brands',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/brands/brands.routes').then((module) => module.brandsRoutes),
        data: {
          permission: BRAND_PERMISSIONS.show,
          title: 'brands.title',
          breadcrumb: 'brands.title',
        },
      },
      {
        path: 'categories',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/categories/categories.routes').then(
            (module) => module.categoriesRoutes,
          ),
        data: {
          permission: CATEGORY_PERMISSIONS.show,
          title: 'categories.title',
          breadcrumb: 'categories.title',
        },
      },
      {
        path: 'products',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/products/products.routes').then((module) => module.productsRoutes),
        data: {
          permission: PRODUCT_PERMISSIONS.show,
          title: 'products.title',
          breadcrumb: 'products.title',
        },
      },
      {
        path: 'faqs',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/faqs/faqs.routes').then((module) => module.faqsRoutes),
        data: {
          permission: FAQ_PERMISSIONS.show,
          title: 'faqs.title',
          breadcrumb: 'faqs.title',
        },
      },
      {
        path: 'faq-categories',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/faqs/faq-categories.routes').then((module) => module.faqCategoryRoutes),
        data: {
          permission: FAQ_CATEGORY_PERMISSIONS.show,
          title: 'faqCategories.title',
          breadcrumb: 'faqCategories.title',
        },
      },
      {
        path: 'tenant-roles',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenant-roles/tenant-roles.routes').then(
            (module) => module.tenantRolesRoutes,
          ),
        data: {
          permission: TENANT_ROLE_PERMISSIONS.show,
          title: 'tenantRoles.title',
          breadcrumb: 'tenantRoles.title',
        },
      },
      {
        path: 'tenant-admins',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenant-admins/tenant-admins.routes').then(
            (module) => module.tenantAdminsRoutes,
          ),
        data: {
          permission: TENANT_ADMIN_PERMISSIONS.show,
          title: 'tenantAdmins.title',
          breadcrumb: 'tenantAdmins.title',
        },
      },
      {
        path: 'vendors',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/vendors/vendors.routes').then((module) => module.vendorsRoutes),
        data: {
          permission: VENDOR_PERMISSIONS.show,
          title: 'vendors.title',
          breadcrumb: 'vendors.title',
        },
      },
      {
        path: 'vendor-admins',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/vendor-admins/vendor-admins.routes').then(
            (module) => module.vendorAdminsRoutes,
          ),
        data: {
          permission: VENDOR_ADMIN_PERMISSIONS.show,
          title: 'vendorAdmins.title',
          breadcrumb: 'vendorAdmins.title',
        },
      },
      {
        path: 'tenant-vendors',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenant-vendors/tenant-vendors.routes').then(
            (module) => module.tenantVendorsRoutes,
          ),
        data: {
          permission: TENANT_VENDOR_PERMISSIONS.show,
          title: 'tenantVendors.title',
          breadcrumb: 'tenantVendors.title',
        },
      },
      {
        path: 'vendor-roles',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/vendor-roles/vendor-roles.routes').then(
            (module) => module.vendorRolesRoutes,
          ),
        data: {
          permission: VENDOR_ROLE_PERMISSIONS.show,
          title: 'vendorRoles.title',
          breadcrumb: 'vendorRoles.title',
        },
      },
      {
        path: 'users',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/users/users.routes').then((module) => module.usersRoutes),
        data: {
          permission: USERS_PERMISSIONS.show,
          title: 'users.title',
          breadcrumb: 'users.title',
        },
      },
      {
        path: 'support-tickets',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/support-tickets/support-tickets.routes').then(
            (module) => module.supportTicketsRoutes,
          ),
        data: {
          permission: SUPPORT_TICKET_PERMISSIONS.show,
          title: 'supportTickets.title',
          breadcrumb: 'supportTickets.title',
        },
      },
      {
        // No `permissionGuard` here, unlike every sibling: the `/me/notifications`
        // inbox child is authenticated-only (it is absent from every `->only([...])`
        // in the controller constructor), so gating the parent on
        // `notifications.show` would hide an operator's own messages from them.
        // The list, detail, edit and broadcast children each carry their own key.
        path: 'notifications',
        loadChildren: () =>
          import('@features/notifications/notifications.routes').then(
            (module) => module.notificationRoutes,
          ),
        data: {
          title: 'notifications.title',
          breadcrumb: 'notifications.title',
        },
      },
      {
        path: 'webhooks',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/webhooks/webhooks.routes').then((module) => module.webhooksRoutes),
        data: {
          permission: WEBHOOK_PERMISSIONS.show,
          title: 'webhooks.title',
          breadcrumb: 'webhooks.title',
        },
      },
      {
        path: 'reports',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reports/reports.routes').then((module) => module.reportsRoutes),
        data: {
          permission: [REPORT_PERMISSIONS.show, REPORT_PERMISSIONS.export],
          title: 'reports.title',
          breadcrumb: 'reports.title',
        },
      },
      {
        // No `jobs.*` ACL group exists — inventing one would invent a key the
        // server never checks. Entry is the any-of union of the seven export
        // grants that can actually produce a row, so whoever can queue a job can
        // watch the queue, and whoever can queue none never lands on a screen
        // that is permanently empty by construction.
        path: 'jobs',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/jobs/jobs.routes').then((module) => module.jobsRoutes),
        data: {
          permission: JOB_CENTER_PERMISSIONS,
          title: 'jobs.title',
          breadcrumb: 'jobs.title',
        },
      },
      {
        path: 'audit-logs',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/audit-logs/audit-logs.routes').then((module) => module.auditLogsRoutes),
        data: {
          permission: AUDIT_LOG_PERMISSIONS.show,
          title: 'auditLogs.title',
          breadcrumb: 'auditLogs.title',
        },
      },
      {
        path: 'search-query-log',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/search-query-log/search-query-log.routes').then(
            (module) => module.searchQueryLogRoutes,
          ),
        data: {
          permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
          title: 'searchQueryLog.title',
          breadcrumb: 'searchQueryLog.title',
        },
      },
      {
        path: 'cms',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/cms-moderation/cms-moderation.routes').then(
            (module) => module.cmsModerationRoutes,
          ),
        data: {
          // Any one of the three read keys reaches the group; each child route
          // re-checks its own resource's key.
          permission: CMS_MODERATION_PERMISSIONS,
          title: 'cms.title',
          breadcrumb: 'cms.title',
        },
      },
      {
        path: 'reviews',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reviews/reviews.routes').then((module) => module.reviewsRoutes),
        data: {
          permission: REVIEW_PERMISSIONS.show,
          title: 'reviews.title',
          breadcrumb: 'reviews.title',
        },
      },
      {
        // No route-level `permission`: `seo.redirects.show` and `seo.meta.show`
        // are independent keys, so each child route guards itself rather than
        // the parent locking out an operator who holds only one.
        path: 'seo',
        loadChildren: () => import('@features/seo/seo.routes').then((module) => module.seoRoutes),
        data: {
          title: 'seo.title',
          breadcrumb: 'seo.title',
        },
      },
      {
        path: 'storefront-settings',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/storefront-settings/storefront-settings.routes').then(
            (module) => module.storefrontSettingsRoutes,
          ),
        data: {
          permission: STOREFRONT_SETTINGS_PERMISSIONS.show,
          title: 'storefrontSettings.title',
          breadcrumb: 'storefrontSettings.title',
        },
      },
      {
        path: 'dev/style-guide',
        canMatch: [devToolsGuard],
        loadComponent: () =>
          import('@dev/style-guide/style-guide.component').then(
            (module) => module.StyleGuideComponent,
          ),
        data: { title: 'Style guide' },
      },
    ],
  },
  {
    path: 'forbidden',
    loadComponent: () =>
      import('@features/forbidden/forbidden.component').then((module) => module.ForbiddenComponent),
    data: { title: 'errors.forbidden.title' },
  },
  {
    path: '**',
    loadComponent: () =>
      import('@features/not-found/not-found.component').then((module) => module.NotFoundComponent),
    data: { title: 'errors.notFound.title' },
  },
];
