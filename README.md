<div align="center">

# CartJoin — Admin Dashboard

**Platform-wide back office for the CartJoin marketplace — every tenant, every vendor, one screen.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Generated types](https://img.shields.io/badge/enums%20%26%20permissions-code%20generated-1F6FEB?style=flat-square)](scripts/generate-backend-types.mjs)
[● Live](https://img.shields.io/badge/%E2%97%8F%20live-admin--cart--join.mahmoud--khairy.com-2EA043?style=flat-square)](https://admin-cart-join.mahmoud-khairy.com)

*Frontend #2 of 4 in the [CartJoin](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB) platform.*

</div>

---

## What this is

The super-admin surface: manage every tenant, approve vendors, read every order and settlement, configure the platform. It consumes the `admin-api` guard of the CartJoin core — the only client allowed to see across tenants.

## Coverage

| Area | Screens |
|---|---|
| **Tenancy** | Tenants, tenant settings, tenant admins, vendor approvals & tenant-vendor links |
| **Catalog** | Products, variants, categories & tree, brands, price lists, taxes |
| **Commerce** | Orders, invoices, refunds, returns, coupons, gift cards, flash sales |
| **Finance** | Settlements, payout statements, commissions, commission adjustments |
| **Ops** | Inventory balances, shipments, support tickets, banners, CMS content, FAQs, SEO meta, webhooks, notifications |
| **Insight** | Ten-plus report pages (revenue, products, vendors…) with a shared filter anatomy |

## Engineering notes

- **Permission-filtered UI** — nav, routes and buttons all render from a generated permission catalogue; nothing hand-written
- **Generated backend types** — `npm run gen:types:check` diffs 133 generated enum/permission files against the Laravel checkout; CI-gradable by design
- **Shared-component discipline** — detail pages, data tables, filter bars, dialogs and status chips are one component each; pages compose them instead of re-styling
- **Detail-page pattern** — every entity gets the same fact-card overview + related-tabs anatomy (orders under a product, statement lines under a settlement)

## Try it — demo account

Log in as the platform super-admin at the [live dashboard](https://admin-cart-join.mahmoud-khairy.com) or against a locally seeded backend.

| App | Demo email | Password |
|---|---|---|
| Admin dashboard | `demo.admin@cartjoin.test` | `Cartjoin@12345` |

The same account works on both — a fresh `migrate --seed` backend creates identical accounts (see the [core README](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB#try-it--seeded-demo-accounts) for the other guards: tenant, vendor, customer).

## Running locally

```bash
npm install --legacy-peer-deps
npm run gen:types:check   # generated types must match the backend checkout
npx ng serve
```

The build expects the Laravel checkout to exist (as the API contract source) for type generation.

## The platform

One of four Angular clients on the [CartJoin core API](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB):

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB) · [Storefront](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Storefront-Frontend) · [Tenant back office](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Tenant-Dashboard-Frontend) · [Vendor portal](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Vendor-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>
