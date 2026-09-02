# Relationship navigation

All implemented detail pages use horizontal Overview tabs. Existing country/state, tenant,
vendor, platform-role, and FAQ-category tabs are retained.

| Parent | Additional related tables | Verified filter / source |
| --- | --- | --- |
| Country | Vendor addresses | VendorAddressController `countryId` |
| Currency | Countries | CountryController `currencyId` |
| Tenant | Users, products, categories, brands, banners, coupons, flash sales, FAQ categories, FAQs, vendor addresses, payout accounts | Respective admin controller `tenantId` |
| Vendor | Products, tenant/vendor links | ProductController / TenantVendorController `vendorId` |
| Tenant/vendor link | Products | ProductController `tenantId` AND `vendorId` |
| Brand | Products | ProductController `brandId` |
| Category | Child categories, products | CategoryController `parentId`; ProductController `categoryId` |
| Tenant role | Tenant administrators | TenantAdminController `roleId` |
| Vendor role | Vendor administrators | VendorAdminController `roleId` |
| Product | Categories | Complete show-only category summaries |
| Flash sale | Products with variant, price and stock fields | Complete show-only rows, including distinct product and variant IDs |
| Coupon | Products, categories, redemptions | Complete resource restriction IDs; GET `/coupons/{id}/redemptions` |

These contracts were checked in the in-repo `Modules/{Area,Product,Category,Brand,Banner,
Coupon,FlashSale,Faqs,User,Tenant,TenantAdmin,Vendor,VendorAdmin}` routes, controllers,
resources, model relationships, and filter implementations. No endpoint or permission is inferred.

`RelatedListComponent` loads the existing feature list only when its permitted tab is opened.
The child injector owns the immutable parent scope. `ListPageController` overwrites conflicting
URL values before fetching and exposes the same scoped query to exports. Parent fields are hidden
from `FilterBarComponent`; switching tabs clears all participating lists' query keys. Changing the
parent recreates the child injector/component. Embedded vendor address/payout tables permit editing
existing rows but only offer creation with a concrete vendor context.

`EntityLinkComponent` centralizes implemented detail paths and show permissions. Column reference
metadata works with ordinary and custom cells in both desktop tables and mobile cards. Detail facts,
parent subtitles, tenant owners, coupon restriction chips, address geography, and known polymorphic
audit actors use the same links. Unknown actor types remain plain text. No per-row lookup requests
are added. Existing email, phone, and external website links retain their original purpose.

Tagus source: `tagus/src/app/ui-kit/tabs/tabs.component.{html,scss}`; existing shared
`DetailTabsComponent`, `DataTableComponent`, `InfoCardComponent`, and their global Tagus styles.
No new theme tokens or layout conventions are introduced.

## Backend adjustments

Under the user's explicit authorization, four files in the **in-repo** backend were adjusted:
ProductController eager-loads category translations; ProductResource serializes `categories: {id,
name}[]` on show. FlashSaleController eager-loads `products.variant.product.translations`;
FlashSaleResource serializes each sale row with `id`, `variant_id`, `product_id`, `product_name`,
`sale_price` (decimal string), `stock_limit`, and `sold_count`. No route, payload, permission, schema,
or other guard changed. Missing product references remain plain text and never navigate by variant ID.

Because that checkout is git-ignored and already has independent working changes, the exact incremental
patch is preserved at `documentation/backend-patches/relationship-read-projections.patch`. Apply those
four read-path changes to the running backend together with this frontend. No backend tests were run:
the backend's AGENTS.md requires an explicit test request; PHP syntax checks are recorded below.
Unimplemented detail destinations (for example redemption orders and product variants) remain text.

## Verification

Automated validation and remaining live visual verification constraints are recorded in `progress.md`.
