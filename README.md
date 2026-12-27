<div align="center">

<img src="public/cartjoin-mark.svg" width="64" height="64" alt="" />

# CartJoin — Admin Dashboard

**Administrators manage tenants, vendor approvals, orders and settlements from a single Angular dashboard.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Generated types](https://img.shields.io/badge/enums%20%26%20permissions-code%20generated-1F6FEB?style=flat-square)](scripts/generate-backend-types.mjs)
[![Live](https://img.shields.io/badge/%E2%97%8F%20live-admin.cartjoin.com-2EA043?style=flat-square)](https://admin.cartjoin.com)
[![CI](https://github.com/mahmoudkhairy159/CartJoin-Admin-Dashboard-Frontend/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/mahmoudkhairy159/CartJoin-Admin-Dashboard-Frontend/actions/workflows/ci.yml)

[Storefront](https://cartjoin.com) · [Merchant platform](https://platform.cartjoin.com/) · [Laravel API](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Product guides](https://github.com/mahmoudkhairy159/CartJoin-Client-Docs)

</div>

After an operator closes a row action with Escape, keyboard focus needs to return to the button that opened it. The [Playwright regression test](e2e/menu-dialog-focus.spec.ts) follows that interaction in the dashboard.

![CartJoin admin in dark mode with platform metrics and shortcuts](https://raw.githubusercontent.com/mahmoudkhairy159/CartJoin-Platform-Frontend/fa359d47885c6f9ac085aa5cff8fad8e390212f2/public/guided-screens/admin-dashboard-960w.webp)

## Try it live — demo accounts

Every surface is deployed and bilingual (English / Arabic). Log in with these demo accounts:

| Surface                         | Link                                                           | Login (identity)            | Password         |
| ------------------------------- | -------------------------------------------------------------- | --------------------------- | ---------------- |
| Storefront — shop as a customer | [cartjoin.com](https://cartjoin.com)                           | `demo.user@cartjoin.test`   | `Cartjoin@12345` |
| Admin dashboard                 | [admin.cartjoin.com](https://admin.cartjoin.com)               | `demo.admin@cartjoin.test`  | `Cartjoin@12345` |
| Tenant dashboard                | [tenant.cartjoin.com](https://tenant.cartjoin.com)             | `demo.tenant@cartjoin.test` | `Cartjoin@12345` |
| Vendor dashboard                | [vendor.cartjoin.com](https://vendor.cartjoin.com)             | `demo.vendor@cartjoin.test` | `Cartjoin@12345` |
| API                             | [app.cartjoin.com](https://app.cartjoin.com)                   | —                           | —                |
| Merchant onboarding             | [platform.cartjoin.com/en](https://platform.cartjoin.com/en)   | —                           | —                |
| Client guides                   | [docs.cartjoin.com/docs/en](https://docs.cartjoin.com/docs/en) | —                           | —                |

The storefront login accepts the demo email or any registered mobile. Data resets with each deployment — create your own test orders freely.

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
- **Generated backend types** — `npm run gen:types:check` checks enums and admin permissions against the [Laravel version used by CI](https://github.com/mahmoudkhairy159/CartJoin-Backend/tree/3a754d6aaf660894915ae7254d6cda88a2286470). For local checks, place that checkout at `Laravel-Multitenancy-Ecommerce-Single-DB/` inside this repository.
- **Shared-component discipline** — detail pages, data tables, filter bars, dialogs and status chips are one component each; pages compose them instead of re-styling
- **Detail-page pattern** — every entity gets the same fact-card overview + related-tabs anatomy (orders under a product, statement lines under a settlement)

**Storefront settings** displays an individual store’s saved configuration. Store operators edit and preview the home introduction and color palettes in their **Storefront Design** workspace. [Storefront settings guide](docs/storefront-settings.md)

CMS page, content-block and menu details offer a read-only storefront preview in English and Arabic at desktop and mobile widths. The **Language** and **Screen size** controls keep their active option highlighted and wrap as groups on narrow panels. The storefront frame receives the record after a handshake with the configured tenant preview origin.

The shared CMS preview adopts the report view's Tagus segmented-control pattern in place of browser-default fieldsets. Group options with `<fieldset>` and `<legend>`, bind each button's selection through `aria-pressed`, and use `app-action-button` for the Close preview action. The preview uses `--appSpace4` for the top inset and `--appTouchTarget` for the options. The focused component tests cover the preview handshake and unavailable states. A local browser fixture checks the layout, touch target size, and keyboard focus in both locales and themes.

Changing the dashboard language refreshes the open catalog list or detail and sends the selected language on new API requests. Lists with images show a dedicated **Image** column immediately after **ID** in English and Arabic reading order. The same field appears in mobile cards. A missing or broken image uses a same-size placeholder. Hover over a thumbnail for a quick look, or click, tap, or press Enter to open the full image. Close the full preview with Escape or the Close button. The full preview is also available on content images in record details, galleries, and upload fields.

On **Products**, **Saved views** keeps the current search text, filters, and sort for your admin account and selected store in this browser. You can save immediately after typing a search. Opening a saved view replaces any search still waiting to apply and returns to the first page.

The [shared filter bar](src/app/shared/components/filter-bar/filter-bar.component.ts) uses [dashboard core](packages/dashboard-core/README.md#entity-filter-labels) to resolve chips for restored filters, including the tenant, brand and category on Products. The menu loads its controls on open. Until the current name is available, the chip shows the selected ID. Changing views, switching language or clearing a filter discards its previous lookup. The [component tests](src/app/shared/components/filter-bar/filter-bar.component.spec.ts) cover delayed responses and independent filters.

In a store's **Settings** tab, choose **Import snapshot file** to review and edit the settings in an exported `.json` file before confirming the overwrite. A plain settings object is also accepted. The dashboard reads the file locally and sends the reviewed settings to the import endpoint. **Clone another store** uses the store picker.

Support ticket details bring the original request, replies, and notes into one conversation. The reply and note composer accepts files by drag and drop or through the file picker. [Support ticket detail guide](docs/support-tickets.md)

### Search and address fields

The [entity picker](src/app/shared/components/entity-select/entity-select.component.ts) clears the previous selection and its options as soon as you type. It waits 300 ms before searching and keeps the input busy while the options or saved label load. The [picker tests](src/app/shared/components/entity-select/entity-select.component.spec.ts) cover overlapping requests. While the list is open or loading, Enter selects the highlighted option if one is available. It cannot submit the surrounding form.

On staff, branch and vendor address forms, changing the country clears both the state and city, including saved values and unfinished searches. The [location fields](src/app/features/geo/components/geo-cascade/geo-cascade.component.ts) wait for the parent selection before fetching options. Paging keeps the parent and active-region filters. The [location tests](src/app/features/geo/components/geo-cascade/geo-cascade.component.spec.ts) check form values and query parameters. The [tenant settings tests](src/app/features/tenant-settings/pages/tenant-settings-editor/tenant-settings-editor.component.spec.ts) also check that reloading the shipping origin keeps fields disabled until their parents are selected.

### Merchant reviews and store settings

The [merchant review screen](src/app/features/billing/applications.component.ts) checks permissions, assignment and application status before showing or performing an action. Only the assigned reviewer with document access can request a document, while the application is under review or awaiting changes.

Each decision sends the revision the reviewer saw. If the server reports a conflict, the dashboard closes the old selection and reloads the list. Select the refreshed application to review it again. Approval notes allow 10 to 1,400 characters. Other review notes allow 10 to 2,000. An optional reason for approving a duplicate needs 10 to 500 characters.

The [review tests](src/app/features/billing/applications.component.spec.ts) cover assignment, allowed actions and stale decisions. The [store settings tests](src/app/features/tenant-settings/pages/tenant-settings-editor/tenant-settings-editor.component.spec.ts) verify that submitting a disabled or read-only form sends no update.

### Action placement

The shared Tagus-derived detail header keeps record actions at the trailing edge and lets them move below the title when space is tight. Use `app-action-button` in the `detailHeaderActions` slot for visible actions and `detailHeaderSecondaryActions` for the **More** menu. For lists, project filter and action controls into `entityCardActions` or `appDataTableActions` to use the responsive toolbar layout.

Use `.app-form-actions` for save and cancel groups and `mat-dialog-actions` inside the shared dialog shell. These groups wrap at the trailing edge in both English and Arabic. Shared text buttons use a 44px minimum height, and table overflow controls use a compact square on desktop that expands for touch and mobile.

### Sidebar and mobile navigation

On desktop, use the header button to collapse the sidebar. Hover over the rail or focus a link to read its labels. Below 1280px, the same button opens a drawer. Switching layouts keeps the desktop rail preference and starts the drawer closed.

Escape, **Close** and a tap outside the drawer return focus to the header button. Opening a different page moves focus to its main content. The dashboard behind the drawer stays still while you scroll the navigation.

The sidebar highlights the most specific link your role can access. For example, **Customer purchase cohorts** has its own link beside **Reports**. Filters and pagination keep the same link highlighted. Detail pages such as `/admins/42` keep the list link current unless the [navigation configuration](src/app/layout/navigation/nav.config.ts) requires an exact path.

The [Tagus sidebar](src/app/layout/sidebar/sidebar.component.ts) and header use the same [layout state](src/app/layout/sidebar/sidebar-collapse.service.ts). Bind `[attr.inert]="collapse.drawerOpen() ? '' : null"` to background controls outside the main column. The [sidebar styles](src/styles/_sidebar.scss) mirror the entrance in Arabic and skip it with reduced motion. The [sidebar tests](src/app/layout/sidebar/sidebar.spec.ts) cover navigation, dismissal and switching between layouts.

## Run locally

Start a [locally seeded CartJoin API](https://github.com/mahmoudkhairy159/CartJoin-Backend) first. Use Node.js 24.15+ (24.x) and npm with the checked-in lockfile.

In `src/environments/environment.development.ts`, set `apiBaseUrl` to `http://localhost:8000/api/admin/v1`.

```bash
npm ci
npm start
```

Open `http://localhost:4200/auth/login` and sign in with a local administrator account you created in the development database.

Run these checks in a separate terminal.

```sh
npm run format:check
npm run lint
npm run knip
npm run audit:duplicates
npm test -- --watch=false
```

Knip follows Angular's entry point, TypeScript and Sass. A same-file reference counts as a use. The named style entries cover Sass `meta.load-css` calls in `src/styles.scss` and `src/dashboard-chrome.scss`. The four Fontsource packages are CSS inputs in `angular.json`. Keep their exact names in sync. The related IDs table is the shared component for complete embedded lists described in [AGENTS.md](AGENTS.md). Angular compilation checks HTML bindings.

The optional duplicate scan prints matches of at least 60 tokens under `src/app`, excluding specs, generated enums and permission keys.

## Generated files

CI runs `npm run gen:types:check` and `npm run gen:icons:check`. Both commands leave the working tree unchanged.

The type generator reads the [Laravel backend](https://github.com/mahmoudkhairy159/CartJoin-Backend) from `./Laravel-Multitenancy-Ecommerce-Single-DB` inside this repository. Use the backend revision pinned in [CI](.github/workflows/ci.yml) to reproduce the check. Run `npm run gen:types` after changing enums or admin permissions in `config/acl.php`.

The Admin return resource sends `refund_progress` as lowercase PHP case names. The generator derives `ReturnRefundProgress` from those names and checks it for drift alongside the backed enums.

After changing icon references or updating dashboard-core, run `npm run gen:icons` with `uv` installed. Commit both `src/styles/_remixicon-subset.scss` and `src/styles/remixicon-subset.woff2`. The generator includes icons used by RTL styles. CI checks the source and output hashes without running Python.

## Dashboard loading

Startup loads the selected translation file. If Arabic is unavailable at startup, the app tries English and keeps the saved preference for the next visit. Keep the English and Arabic keys in sync. The browser selects WOFF2 fonts by Unicode range. Charts reserve their layout space and load the renderer when they enter the viewport. Test a cold login and a chart page in each language after changing these paths.

## Deploy to the Dell

Pushes to `master` build and test the dashboard on GitHub. Once the Dell runner is configured, it publishes the successful build to the admin site and verifies the release in English and Arabic. [One-time WSL setup](docs/admin-deployment.md)

## The platform

CartJoin also includes a [merchant platform](https://github.com/mahmoudkhairy159/CartJoin-Platform-Frontend) and these companion repositories.

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Storefront](https://github.com/mahmoudkhairy159/CartJoin-Storefront-Frontend) · [Tenant back office](https://github.com/mahmoudkhairy159/CartJoin-Tenant-Dashboard-Frontend) · [Vendor portal](https://github.com/mahmoudkhairy159/CartJoin-Vendor-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>

## Report generation and exports

Customer cohorts, merchant lifecycle, order operations and shopping funnel use the
[report job tracker](src/app/features/reports/report-job-tracker.ts). Generation
and export run independently. Each tracker checks immediately and then every
three seconds for up to 40 ticks. It skips ticks while a request is pending and
times out each request after 15 seconds. A slow job can still be running after
the last check. Generation is unavailable until the snapshot request finishes.
If a status check times out or fails, **Recheck export** uses the existing job ID.

Changing the applied period or leaving a report cancels outstanding checks.
Changing the selected store also cancels checks for the previous scope.
The [cohort tests](src/app/features/reports/cohorts/cohort-report.component.spec.ts)
cover cancellation, export retries and generation refresh.
