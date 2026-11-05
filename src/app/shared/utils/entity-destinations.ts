import { PermissionKey } from '@core/authorization/permission-keys';
import { ADMIN_PERMISSIONS } from '@features/admins/admins.permissions';
import { ROLE_PERMISSIONS } from '@features/roles/roles.permissions';
import { TENANT_PERMISSIONS } from '@features/tenants/tenants.permissions';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_ROLE_PERMISSIONS } from '@features/tenant-roles/tenant-roles.permissions';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { VENDOR_PERMISSIONS } from '@features/vendors/vendors.permissions';
import { VENDOR_ADMIN_PERMISSIONS } from '@features/vendor-admins/vendor-admins.permissions';
import { VENDOR_ROLE_PERMISSIONS } from '@features/vendor-roles/vendor-roles.permissions';
import { TENANT_VENDOR_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { BRAND_PERMISSIONS } from '@features/brands/brands.permissions';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { COUPON_PERMISSIONS } from '@features/coupons/coupons.permissions';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import { REFUND_PERMISSIONS } from '@features/refunds/refunds.permissions';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import { SHIPMENT_PERMISSIONS } from '@features/shipments/shipments.permissions';
import { SHIPPING_PROVIDER_PERMISSIONS } from '@features/shipping-providers/shipping-providers.permissions';
import { FLASH_SALE_PERMISSIONS } from '@features/flash-sales/flash-sales.permissions';
import { BANNER_PERMISSIONS } from '@features/banners/banners.permissions';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import { CURRENCY_PERMISSIONS } from '@features/currencies/currencies.permissions';
import { FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { FAQ_CATEGORY_PERMISSIONS } from '@features/faqs/faq-categories.permissions';
import {
  COUNTRY_PERMISSIONS,
  STATE_PERMISSIONS,
  CITY_PERMISSIONS,
} from '@features/geo/geo.permissions';
import { TAG_PERMISSIONS, COLOR_PERMISSIONS } from '@features/core/core.permissions';
import { PRICE_LIST_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { USER_GROUP_PERMISSIONS } from '@features/user-groups/user-groups.permissions';
import { NOTIFICATION_PERMISSIONS } from '@features/notifications/notifications.permissions';
import { SUPPORT_TICKET_PERMISSIONS } from '@features/support-tickets/support-tickets.permissions';
import {
  CMS_PAGE_PERMISSIONS,
  CONTENT_BLOCK_PERMISSIONS,
  NAVIGATION_MENU_PERMISSIONS,
} from '@features/cms-moderation/cms-moderation.permissions';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';

/** Only implemented, independently guarded detail destinations. */
export const ENTITY_DESTINATIONS = {
  admin: { path: ['/admins'], permission: ADMIN_PERMISSIONS.show },
  role: { path: ['/roles'], permission: ROLE_PERMISSIONS.show },
  tenant: { path: ['/tenants'], permission: TENANT_PERMISSIONS.show },
  'tenant-admin': { path: ['/tenant-admins'], permission: TENANT_ADMIN_PERMISSIONS.show },
  'tenant-role': { path: ['/tenant-roles'], permission: TENANT_ROLE_PERMISSIONS.show },
  'tenant-branch': { path: ['/tenant-branches'], permission: TENANT_BRANCH_PERMISSIONS.show },
  user: { path: ['/users'], permission: USERS_PERMISSIONS.show },
  vendor: { path: ['/vendors'], permission: VENDOR_PERMISSIONS.show },
  'vendor-admin': { path: ['/vendor-admins'], permission: VENDOR_ADMIN_PERMISSIONS.show },
  'vendor-role': { path: ['/vendor-roles'], permission: VENDOR_ROLE_PERMISSIONS.show },
  'tenant-vendor': { path: ['/tenant-vendors'], permission: TENANT_VENDOR_PERMISSIONS.show },
  brand: { path: ['/brands'], permission: BRAND_PERMISSIONS.show },
  category: { path: ['/categories'], permission: CATEGORY_PERMISSIONS.show },
  product: { path: ['/products'], permission: PRODUCT_PERMISSIONS.show },
  coupon: { path: ['/coupons'], permission: COUPON_PERMISSIONS.show },
  order: { path: ['/orders'], permission: ORDER_PERMISSIONS.show },
  invoice: { path: ['/invoices'], permission: INVOICE_PERMISSIONS.show },
  payment: { path: ['/payments'], permission: PAYMENT_PERMISSIONS.show },
  refund: { path: ['/refunds'], permission: REFUND_PERMISSIONS.show },
  commission: { path: ['/commissions'], permission: COMMISSION_PERMISSIONS.show },
  return: { path: ['/returns'], permission: RETURN_PERMISSIONS.show },
  shipment: { path: ['/shipments'], permission: SHIPMENT_PERMISSIONS.show },
  'shipping-provider': {
    path: ['/shipping-providers'],
    permission: SHIPPING_PROVIDER_PERMISSIONS.show,
  },
  'flash-sale': { path: ['/flash-sales'], permission: FLASH_SALE_PERMISSIONS.show },
  banner: { path: ['/banners'], permission: BANNER_PERMISSIONS.show },
  tax: { path: ['/taxes'], permission: TAX_PERMISSIONS.show },
  currency: { path: ['/currencies'], permission: CURRENCY_PERMISSIONS.show },
  faq: { path: ['/faqs'], permission: FAQ_PERMISSIONS.show },
  'faq-category': { path: ['/faq-categories'], permission: FAQ_CATEGORY_PERMISSIONS.show },
  country: { path: ['/geo/countries'], permission: COUNTRY_PERMISSIONS.show },
  state: { path: ['/geo/states'], permission: STATE_PERMISSIONS.show },
  city: { path: ['/geo/cities'], permission: CITY_PERMISSIONS.show },
  'price-list': { path: ['/price-lists'], permission: PRICE_LIST_PERMISSIONS.show },
  'user-group': { path: ['/user-groups'], permission: USER_GROUP_PERMISSIONS.show },
  tag: { path: ['/tags'], permission: TAG_PERMISSIONS.show },
  color: { path: ['/colors'], permission: COLOR_PERMISSIONS.show },
  notification: { path: ['/notifications'], permission: NOTIFICATION_PERMISSIONS.show },
  'support-ticket': { path: ['/support-tickets'], permission: SUPPORT_TICKET_PERMISSIONS.show },
  // CMS moderation: read-only detail screens, each gated on its own show key.
  // The three exist as destinations even though nothing links to them today,
  // because a navigation menu item's `entity_type`/`entity_id` pair already
  // names a CMS page as a link target — the resolver for that lives on the
  // tenant guard, and this is the route it would point at here.
  'cms-page': { path: ['/cms/pages'], permission: CMS_PAGE_PERMISSIONS.show },
  'navigation-menu': {
    path: ['/cms/navigation-menus'],
    permission: NAVIGATION_MENU_PERMISSIONS.show,
  },
  'content-block': { path: ['/cms/content-blocks'], permission: CONTENT_BLOCK_PERMISSIONS.show },
  // `GET /reviews/{review}` exists (Modules/Review/routes/admin-api.php:19) and
  // is guarded by `reviews.show`, so a review row is a real destination.
  review: { path: ['/reviews'], permission: REVIEW_PERMISSIONS.show },
  // No `webhook` entry: the admin guard exposes no single-webhook show route
  // (only the two lists and the block/unblock pair), so a destination here
  // would resolve to a detail page that does not exist.
} as const satisfies Record<string, { path: readonly string[]; permission: PermissionKey }>;
export type EntityType = keyof typeof ENTITY_DESTINATIONS;
export interface EntityReference {
  type: EntityType;
  id: number | null | undefined;
}

export function entityCommands(
  type: EntityType,
  id: number | null | undefined,
): (string | number)[] | null {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
    ? [...ENTITY_DESTINATIONS[type].path, id]
    : null;
}

/** Resources use Str::snake(class_basename(actor)); never infer a route from an arbitrary morph string. */
export function auditEntityType(type: string | null | undefined): EntityType | null {
  switch (type) {
    case 'admin':
      return 'admin';
    case 'tenant_admin':
      return 'tenant-admin';
    case 'vendor_admin':
      return 'vendor-admin';
    case 'user':
      return 'user';
    default:
      return null;
  }
}
