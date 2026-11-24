<div align="center">

<img src="public/cartjoin-mark.svg" width="64" height="64" alt="" />

# CartJoin — Admin Dashboard

**Platform-wide back office for the CartJoin marketplace — every tenant, every vendor, one screen.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Generated types](https://img.shields.io/badge/enums%20%26%20permissions-code%20generated-1F6FEB?style=flat-square)](scripts/generate-backend-types.mjs)
[![Live](https://img.shields.io/badge/%E2%97%8F%20live-admin--cart--join.mahmoud--khairy.com-2EA043?style=flat-square)](https://admin-cart-join.mahmoud-khairy.com)

_Frontend #2 of 4 in the [CartJoin](https://github.com/mahmoudkhairy159/CartJoin-Backend) platform._

</div>

---

## What this is

The super-admin surface: manage every tenant, approve vendors, read every order and settlement, configure the platform. It consumes the `admin-api` guard of the CartJoin core — the only client allowed to see across tenants.

## Coverage

| Area         | Screens                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| **Tenancy**  | Tenants, tenant settings, tenant admins, vendor approvals & tenant-vendor links                               |
| **Catalog**  | Products, variants, categories & tree, brands, price lists, taxes                                             |
| **Commerce** | Orders, invoices, refunds, returns, coupons, gift cards, flash sales                                          |
| **Finance**  | Settlements, payout statements, commissions, commission adjustments                                           |
| **Ops**      | Inventory balances, shipments, support tickets, banners, CMS content, FAQs, SEO meta, webhooks, notifications |
| **Insight**  | Ten-plus report pages (revenue, products, vendors…) with a shared filter anatomy                              |

## Engineering notes

- **Permission-filtered UI** — nav, routes and buttons all render from a generated permission catalogue; nothing hand-written
- **Generated backend types** — `npm run gen:types:check` diffs 133 generated enum/permission files against the Laravel checkout; CI-gradable by design
- **Shared-component discipline** — detail pages, data tables, filter bars, dialogs and status chips are one component each; pages compose them instead of re-styling
- **Detail-page pattern** — every entity gets the same fact-card overview + related-tabs anatomy (orders under a product, statement lines under a settlement)

**Storefront settings** displays an individual store’s saved configuration. Store operators edit and preview the home introduction and color palettes in their **Storefront Design** workspace. [Storefront settings guide](docs/storefront-settings.md)

CMS page, content-block and menu details offer a read-only storefront preview in English and Arabic at desktop and mobile widths. The **Language** and **Screen size** controls keep their active option highlighted and wrap as groups on narrow panels. The storefront frame receives the record after a handshake with the configured tenant preview origin.

The shared CMS preview adopts the report view's Tagus segmented-control pattern in place of browser-default fieldsets. Group options with `<fieldset>` and `<legend>`, bind each button's selection through `aria-pressed`, and use `app-action-button` for the Close preview action. The preview uses `--appSpace4` for the top inset and `--appTouchTarget` for the options. The focused component tests cover the preview handshake and unavailable states. A local browser fixture checks the layout, touch target size, and keyboard focus in both locales and themes.

Changing the dashboard language refreshes the open catalog list or detail and sends the selected language on new API requests. Lists with images show a dedicated **Image** column immediately after **ID** in English and Arabic reading order. The same field appears in mobile cards. A missing or broken image uses a same-size placeholder. Hover over a thumbnail for a quick look, or click, tap, or press Enter to open the full image. Close the full preview with Escape or the Close button. The full preview is also available on content images in record details, galleries, and upload fields.

On **Products**, **Saved views** keeps the current search text, filters, and sort for your admin account and selected store in this browser. You can save immediately after typing a search. Opening a saved view replaces any search still waiting to apply and returns to the first page.

In a store's **Settings** tab, choose **Import snapshot file** to review and edit the settings in an exported `.json` file before confirming the overwrite. A plain settings object is also accepted. The dashboard reads the file locally and sends the reviewed settings to the import endpoint. **Clone another store** uses the store picker.

Support ticket details bring the original request, replies, and notes into one conversation. The reply and note composer accepts files by drag and drop or through the file picker. [Support ticket detail guide](docs/support-tickets.md)

### Action placement

The shared Tagus-derived detail header keeps record actions at the trailing edge and lets them move below the title when space is tight. Use `app-action-button` in the `detailHeaderActions` slot for visible actions and `detailHeaderSecondaryActions` for the **More** menu. For lists, project filter and action controls into `entityCardActions` or `appDataTableActions` to use the responsive toolbar layout.

Use `.app-form-actions` for save and cancel groups and `mat-dialog-actions` inside the shared dialog shell. These groups wrap at the trailing edge in both English and Arabic. Shared text buttons use a 44px minimum height, and table overflow controls use a compact square on desktop that expands for touch and mobile.

## Run locally and try the demo

Start a [locally seeded CartJoin API](https://github.com/mahmoudkhairy159/CartJoin-Backend#running-locally) first. Use Node.js 24.15+ (24.x) and npm with the checked-in lockfile.

In `src/environments/environment.development.ts`, set `apiBaseUrl` to `http://localhost:8000/api/admin/v1`.

```bash
npm ci
npm start
```

Open `http://localhost:4200/auth/login` and sign in.

| Email                      | Password         |
| -------------------------- | ---------------- |
| `demo.admin@cartjoin.test` | `Cartjoin@12345` |

Open the tenants or vendors list to explore the seeded marketplace.

## Deploy to the Dell

Pushes to `master` build and test the dashboard on GitHub. Once the Dell runner is configured, it publishes the successful build to the admin site and verifies the release in English and Arabic. [One-time WSL setup](docs/admin-deployment.md)

## The platform

One of four Angular clients on the [CartJoin core API](https://github.com/mahmoudkhairy159/CartJoin-Backend):

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Storefront](https://github.com/mahmoudkhairy159/CartJoin-Storefront-Frontend) · [Tenant back office](https://github.com/mahmoudkhairy159/CartJoin-Tenant-Dashboard-Frontend) · [Vendor portal](https://github.com/mahmoudkhairy159/CartJoin-Vendor-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>
