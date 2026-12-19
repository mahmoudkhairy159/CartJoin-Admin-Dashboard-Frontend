// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
// 259 permission keys from 45 module acl.php files.
// Admin surface only — tenant_acl.php / vendor_acl.php are out of scope.

/**
 * Every permission key the admin guard can hold.
 *
 * Keys are opaque strings. Do NOT parse them — the shape is not uniformly
 * `resource.action`: some are multi-segment (`catalog.products.publish`,
 * `payments.transactions.show`) and some resources are snake_case
 * (`user_groups.show`).
 */
export type PermissionKey =
  // Admin
  | 'admins.create'
  | 'admins.deactivate'
  | 'admins.destroy'
  | 'admins.export'
  | 'admins.import'
  | 'admins.reactivate'
  | 'admins.show'
  | 'admins.update'
  | 'roles.create'
  | 'roles.destroy'
  | 'roles.show'
  | 'roles.update'
  // Area
  | 'cities.create'
  | 'cities.destroy'
  | 'cities.export'
  | 'cities.show'
  | 'cities.update'
  | 'countries.create'
  | 'countries.destroy'
  | 'countries.export'
  | 'countries.show'
  | 'countries.update'
  | 'states.create'
  | 'states.destroy'
  | 'states.export'
  | 'states.show'
  | 'states.update'
  // AuditLog
  | 'audit-logs.export'
  | 'audit-logs.show'
  // Banner
  | 'banners.create'
  | 'banners.destroy'
  | 'banners.show'
  | 'banners.update'
  // Brand
  | 'brands.create'
  | 'brands.destroy'
  | 'brands.export'
  | 'brands.show'
  | 'brands.update'
  // Category
  | 'categories.create'
  | 'categories.destroy'
  | 'categories.export'
  | 'categories.show'
  | 'categories.update'
  // Cms
  | 'cms-pages.moderate'
  | 'cms-pages.show'
  | 'content-blocks.moderate'
  | 'content-blocks.show'
  | 'navigation-menus.moderate'
  | 'navigation-menus.show'
  // Commission
  | 'commission-rules.show'
  | 'commission.adjust'
  | 'commission.report'
  | 'commission.show'
  // Core
  | 'colors.create'
  | 'colors.destroy'
  | 'colors.show'
  | 'colors.update'
  | 'configs.show'
  | 'configs.update'
  | 'import-templates.show'
  | 'queue-operations.show'
  | 'tags.create'
  | 'tags.destroy'
  | 'tags.show'
  | 'tags.update'
  | 'uploads.generate'
  // Coupon
  | 'coupons.create'
  | 'coupons.destroy'
  | 'coupons.export'
  | 'coupons.redemptions.show'
  | 'coupons.show'
  | 'coupons.update'
  // Currency
  | 'currencies.create'
  | 'currencies.destroy'
  | 'currencies.show'
  | 'currencies.update'
  // Dashboard
  | 'dashboard.show'
  // Faqs
  | 'faq-categories.create'
  | 'faq-categories.destroy'
  | 'faq-categories.export'
  | 'faq-categories.show'
  | 'faq-categories.update'
  | 'faqs.create'
  | 'faqs.destroy'
  | 'faqs.export'
  | 'faqs.show'
  | 'faqs.update'
  // FlashSale
  | 'flash-sales.moderate'
  | 'flash-sales.show'
  | 'flash-sales.update'
  // GiftCard
  | 'gift-cards.reconcile'
  | 'gift-cards.reconciliation.manage'
  | 'gift-cards.security-monitor'
  | 'gift-cards.security.manage'
  | 'gift-cards.show'
  // Inventory
  | 'inventory.balances.show'
  // Invoice
  | 'invoices.export'
  | 'invoices.show'
  // Loyalty
  | 'loyalty.programs.show-all'
  | 'loyalty.reconcile'
  | 'loyalty.risk-monitor'
  // MarketplaceOps
  | 'marketplace-cases.review'
  | 'marketplace-operations.show'
  // Notification
  | 'notification-campaigns.cancel'
  | 'notification-campaigns.manage'
  | 'notification-campaigns.send'
  | 'notification-campaigns.show'
  | 'notifications.broadcast-all'
  | 'notifications.destroy'
  | 'notifications.resend'
  | 'notifications.send'
  | 'notifications.show'
  | 'notifications.update'
  // Order
  | 'orders.show'
  // OrderReturn
  | 'returns.show'
  // Payment
  | 'payment-reconciliation.review'
  | 'payment-reconciliation.show'
  | 'payments.export'
  | 'payments.gateways.manage'
  | 'payments.transactions.show'
  // PriceList
  | 'price_lists.show'
  | 'user_groups.show'
  // Product
  | 'catalog.attributes.manage'
  | 'catalog.products.create'
  | 'catalog.products.destroy'
  | 'catalog.products.export'
  | 'catalog.products.import'
  | 'catalog.products.publish'
  | 'catalog.products.show'
  | 'catalog.products.update'
  // Refund
  | 'refund-reconciliation.show'
  | 'refunds.show'
  // Reports
  | 'reports.export'
  | 'reports.generate'
  | 'reports.show'
  // Review
  | 'reviews.reject'
  | 'reviews.show'
  // Search
  | 'search-query-log.show'
  // Seo
  | 'seo.meta.show'
  | 'seo.redirects.show'
  // Settings
  | 'settings.feature-flags.manage'
  | 'settings.feature-flags.show'
  | 'settings.feature-releases.approve'
  | 'settings.feature-releases.communicate'
  | 'settings.feature-releases.emergency'
  | 'settings.feature-releases.manage'
  | 'settings.feature-releases.show'
  | 'settings.platform.manage'
  | 'settings.platform.show'
  | 'settings.tenant.export'
  | 'settings.tenant.import'
  | 'settings.tenant.manage'
  | 'settings.tenant.show'
  // SettlementPayout
  | 'payouts.hold'
  | 'payouts.reconcile'
  | 'payouts.show-all'
  | 'settlements.show-all'
  // Shipping
  | 'shipments.show'
  // ShippingProvider
  | 'shipping-providers.create'
  | 'shipping-providers.destroy'
  | 'shipping-providers.show'
  | 'shipping-providers.show-cod-statements'
  | 'shipping-providers.update'
  // Storefront
  | 'discovery.review'
  | 'storefront.settings.show'
  // Subscription
  | 'merchant-applications.documents'
  | 'merchant-applications.manage'
  | 'merchant-applications.show'
  | 'subscriptions.finance'
  | 'subscriptions.manage'
  | 'subscriptions.show'
  // SupportTicket
  | 'support-tickets.assign'
  | 'support-tickets.escalate'
  | 'support-tickets.export'
  | 'support-tickets.reply'
  | 'support-tickets.show'
  | 'support-tickets.transition'
  | 'support-tickets.update'
  // Tax
  | 'taxes.create'
  | 'taxes.destroy'
  | 'taxes.export'
  | 'taxes.show'
  | 'taxes.update'
  // Tenant
  | 'tenant-branches.create'
  | 'tenant-branches.destroy'
  | 'tenant-branches.export'
  | 'tenant-branches.import'
  | 'tenant-branches.show'
  | 'tenant-branches.update'
  | 'tenants.act-as'
  | 'tenants.create'
  | 'tenants.cross-tenant'
  | 'tenants.destroy'
  | 'tenants.export'
  | 'tenants.import'
  | 'tenants.show'
  | 'tenants.support-access'
  | 'tenants.update'
  // TenantAdmin
  | 'tenant-admins.create'
  | 'tenant-admins.destroy'
  | 'tenant-admins.export'
  | 'tenant-admins.import'
  | 'tenant-admins.show'
  | 'tenant-admins.update'
  | 'tenant-roles.create'
  | 'tenant-roles.destroy'
  | 'tenant-roles.show'
  | 'tenant-roles.update'
  // User
  | 'users.create'
  | 'users.destroy'
  | 'users.duplicate_review'
  | 'users.erase'
  | 'users.export'
  | 'users.import'
  | 'users.merge'
  | 'users.show'
  | 'users.update'
  // Vendor
  | 'tenant-vendors.approve'
  | 'tenant-vendors.commission-update'
  | 'tenant-vendors.create'
  | 'tenant-vendors.pending'
  | 'tenant-vendors.reject'
  | 'tenant-vendors.show'
  | 'tenant-vendors.suspend'
  | 'vendor-documents.approve'
  | 'vendor-documents.create'
  | 'vendor-documents.destroy'
  | 'vendor-documents.reject'
  | 'vendor-documents.show'
  | 'vendor-documents.update'
  | 'vendor-payout-accounts.create'
  | 'vendor-payout-accounts.destroy'
  | 'vendor-payout-accounts.show'
  | 'vendor-payout-accounts.update'
  | 'vendor-payout-accounts.verify'
  | 'vendors.create'
  | 'vendors.destroy'
  | 'vendors.export'
  | 'vendors.import'
  | 'vendors.show'
  | 'vendors.update'
  // VendorAdmin
  | 'vendor-admins.create'
  | 'vendor-admins.destroy'
  | 'vendor-admins.export'
  | 'vendor-admins.import'
  | 'vendor-admins.show'
  | 'vendor-admins.update'
  | 'vendor-roles.create'
  | 'vendor-roles.destroy'
  | 'vendor-roles.show'
  | 'vendor-roles.update'
  // Wallet
  | 'wallet.accounts.compliance-freeze'
  | 'wallet.accounts.compliance-unfreeze'
  | 'wallet.overview.show'
  | 'wallet.reconciliation.show'
  // Webhook
  | 'webhook-deliveries.diagnostics'
  | 'webhook-deliveries.show'
  | 'webhooks.block'
  | 'webhooks.unblock';

export const PERMISSION_KEYS: readonly PermissionKey[] = [
  'admins.create',
  'admins.deactivate',
  'admins.destroy',
  'admins.export',
  'admins.import',
  'admins.reactivate',
  'admins.show',
  'admins.update',
  'audit-logs.export',
  'audit-logs.show',
  'banners.create',
  'banners.destroy',
  'banners.show',
  'banners.update',
  'brands.create',
  'brands.destroy',
  'brands.export',
  'brands.show',
  'brands.update',
  'catalog.attributes.manage',
  'catalog.products.create',
  'catalog.products.destroy',
  'catalog.products.export',
  'catalog.products.import',
  'catalog.products.publish',
  'catalog.products.show',
  'catalog.products.update',
  'categories.create',
  'categories.destroy',
  'categories.export',
  'categories.show',
  'categories.update',
  'cities.create',
  'cities.destroy',
  'cities.export',
  'cities.show',
  'cities.update',
  'cms-pages.moderate',
  'cms-pages.show',
  'colors.create',
  'colors.destroy',
  'colors.show',
  'colors.update',
  'commission-rules.show',
  'commission.adjust',
  'commission.report',
  'commission.show',
  'configs.show',
  'configs.update',
  'content-blocks.moderate',
  'content-blocks.show',
  'countries.create',
  'countries.destroy',
  'countries.export',
  'countries.show',
  'countries.update',
  'coupons.create',
  'coupons.destroy',
  'coupons.export',
  'coupons.redemptions.show',
  'coupons.show',
  'coupons.update',
  'currencies.create',
  'currencies.destroy',
  'currencies.show',
  'currencies.update',
  'dashboard.show',
  'discovery.review',
  'faq-categories.create',
  'faq-categories.destroy',
  'faq-categories.export',
  'faq-categories.show',
  'faq-categories.update',
  'faqs.create',
  'faqs.destroy',
  'faqs.export',
  'faqs.show',
  'faqs.update',
  'flash-sales.moderate',
  'flash-sales.show',
  'flash-sales.update',
  'gift-cards.reconcile',
  'gift-cards.reconciliation.manage',
  'gift-cards.security-monitor',
  'gift-cards.security.manage',
  'gift-cards.show',
  'import-templates.show',
  'inventory.balances.show',
  'invoices.export',
  'invoices.show',
  'loyalty.programs.show-all',
  'loyalty.reconcile',
  'loyalty.risk-monitor',
  'marketplace-cases.review',
  'marketplace-operations.show',
  'merchant-applications.documents',
  'merchant-applications.manage',
  'merchant-applications.show',
  'navigation-menus.moderate',
  'navigation-menus.show',
  'notification-campaigns.cancel',
  'notification-campaigns.manage',
  'notification-campaigns.send',
  'notification-campaigns.show',
  'notifications.broadcast-all',
  'notifications.destroy',
  'notifications.resend',
  'notifications.send',
  'notifications.show',
  'notifications.update',
  'orders.show',
  'payment-reconciliation.review',
  'payment-reconciliation.show',
  'payments.export',
  'payments.gateways.manage',
  'payments.transactions.show',
  'payouts.hold',
  'payouts.reconcile',
  'payouts.show-all',
  'price_lists.show',
  'queue-operations.show',
  'refund-reconciliation.show',
  'refunds.show',
  'reports.export',
  'reports.generate',
  'reports.show',
  'returns.show',
  'reviews.reject',
  'reviews.show',
  'roles.create',
  'roles.destroy',
  'roles.show',
  'roles.update',
  'search-query-log.show',
  'seo.meta.show',
  'seo.redirects.show',
  'settings.feature-flags.manage',
  'settings.feature-flags.show',
  'settings.feature-releases.approve',
  'settings.feature-releases.communicate',
  'settings.feature-releases.emergency',
  'settings.feature-releases.manage',
  'settings.feature-releases.show',
  'settings.platform.manage',
  'settings.platform.show',
  'settings.tenant.export',
  'settings.tenant.import',
  'settings.tenant.manage',
  'settings.tenant.show',
  'settlements.show-all',
  'shipments.show',
  'shipping-providers.create',
  'shipping-providers.destroy',
  'shipping-providers.show',
  'shipping-providers.show-cod-statements',
  'shipping-providers.update',
  'states.create',
  'states.destroy',
  'states.export',
  'states.show',
  'states.update',
  'storefront.settings.show',
  'subscriptions.finance',
  'subscriptions.manage',
  'subscriptions.show',
  'support-tickets.assign',
  'support-tickets.escalate',
  'support-tickets.export',
  'support-tickets.reply',
  'support-tickets.show',
  'support-tickets.transition',
  'support-tickets.update',
  'tags.create',
  'tags.destroy',
  'tags.show',
  'tags.update',
  'taxes.create',
  'taxes.destroy',
  'taxes.export',
  'taxes.show',
  'taxes.update',
  'tenant-admins.create',
  'tenant-admins.destroy',
  'tenant-admins.export',
  'tenant-admins.import',
  'tenant-admins.show',
  'tenant-admins.update',
  'tenant-branches.create',
  'tenant-branches.destroy',
  'tenant-branches.export',
  'tenant-branches.import',
  'tenant-branches.show',
  'tenant-branches.update',
  'tenant-roles.create',
  'tenant-roles.destroy',
  'tenant-roles.show',
  'tenant-roles.update',
  'tenant-vendors.approve',
  'tenant-vendors.commission-update',
  'tenant-vendors.create',
  'tenant-vendors.pending',
  'tenant-vendors.reject',
  'tenant-vendors.show',
  'tenant-vendors.suspend',
  'tenants.act-as',
  'tenants.create',
  'tenants.cross-tenant',
  'tenants.destroy',
  'tenants.export',
  'tenants.import',
  'tenants.show',
  'tenants.support-access',
  'tenants.update',
  'uploads.generate',
  'user_groups.show',
  'users.create',
  'users.destroy',
  'users.duplicate_review',
  'users.erase',
  'users.export',
  'users.import',
  'users.merge',
  'users.show',
  'users.update',
  'vendor-admins.create',
  'vendor-admins.destroy',
  'vendor-admins.export',
  'vendor-admins.import',
  'vendor-admins.show',
  'vendor-admins.update',
  'vendor-documents.approve',
  'vendor-documents.create',
  'vendor-documents.destroy',
  'vendor-documents.reject',
  'vendor-documents.show',
  'vendor-documents.update',
  'vendor-payout-accounts.create',
  'vendor-payout-accounts.destroy',
  'vendor-payout-accounts.show',
  'vendor-payout-accounts.update',
  'vendor-payout-accounts.verify',
  'vendor-roles.create',
  'vendor-roles.destroy',
  'vendor-roles.show',
  'vendor-roles.update',
  'vendors.create',
  'vendors.destroy',
  'vendors.export',
  'vendors.import',
  'vendors.show',
  'vendors.update',
  'wallet.accounts.compliance-freeze',
  'wallet.accounts.compliance-unfreeze',
  'wallet.overview.show',
  'wallet.reconciliation.show',
  'webhook-deliveries.diagnostics',
  'webhook-deliveries.show',
  'webhooks.block',
  'webhooks.unblock',
] as const;

export function isPermissionKey(value: unknown): value is PermissionKey {
  return (PERMISSION_KEYS as readonly unknown[]).includes(value);
}
