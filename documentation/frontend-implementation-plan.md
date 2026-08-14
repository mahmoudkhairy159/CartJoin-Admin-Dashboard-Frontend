# Frontend Implementation Plan

**Project:** Angular Multitenancy E-commerce Admin Dashboard (Frontend)
**Backend:** `Laravel-Multitenancy-Ecommerce-Single-DB` (Laravel 12 modular monolith, single shared database)
**Visual/UX reference:** Tagus — Material Design Angular Admin Dashboard Template (ThemeForest `B5XFTUCx`)
**Status:** Planning document — **no implementation has started**
**Last updated:** 2026-08-15

---

## 0. How to read this document

This is the single planning source for building the frontend. It is written so that a
developer *or* an AI agent can execute it without re-deriving decisions.

Rules that apply to everything below:

1. **The backend is the contract.** Never invent an endpoint, field, status code, or
   permission key. If something is not in `documentation/api-reference.md`, the Postman
   collections, or the module route files of the backend repo, it does **not** exist yet —
   record it in [§14 Open questions](#14-risks-assumptions-and-open-questions) instead of
   guessing.
2. **Tenant isolation is not a frontend concern to "improve".** The frontend mirrors it; it
   never works around it. See [§5](#5-tenant-context-handling).
3. **Tagus is a reference, not a dependency.** See [§8.0](#80-licensing-and-how-to-use-tagus)
   for the licensing rules on copying from the template.
4. Anything marked **DECISION** is a choice already made in this plan; anything marked
   **OPEN** requires an answer before the affected phase starts.

### Source material actually inspected for this plan

| Source | What was taken from it |
|---|---|
| `documentation/api-reference.md` (885 lines) | Guard prefixes, response envelope, per-surface endpoint inventory, implemented-vs-planned split |
| `documentation/multitenancy.md` | Tenant resolution per guard, `X-Tenant-ID` rules, 404-not-403 contract, vendor dual-scoping |
| `documentation/ai-context.md` | Guards, enum conventions, architecture rules, module status |
| `documentation/README.md` (Module Status Matrix) | Which modules are Active / Implemented / Scaffolded / Planned |
| `documentation/postman/*.postman_collection.json` | Authoritative per-surface feature grouping (used to build [§10](#10-featuremodule-breakdown)) |
| `Modules/Auth/App/Http/Controllers/{Admin,Vendor}/AuthController.php` | Login response shape, error status codes |
| `Modules/Admin/App/resources/Role/BaseRoleResource.php` | Where the permission list comes from |
| `Modules/{Vendor,VendorAdmin}/routes/vendor-api.php` | Vendor portal surface; absence of a workspace-list endpoint |
| Tagus `tagus/src/**` | Layout shell, sidebar/header behavior, theme service, SCSS token set, Material usage |
| Current frontend repo (`package.json`, `angular.json`, `src/`) | Angular 22 + SSR bare scaffold, Vitest, CSS (not SCSS) |

---

## 1. Frontend architecture overview

### 1.1 Current state of this repository

The repo is a **bare `ng new` scaffold**, nothing has been built yet:

- Angular **22.1** (standalone, no `NgModule`s, no `zone.js` dependency listed → **zoneless**)
- **SSR enabled** (`@angular/ssr`, `outputMode: "server"`, `src/server.ts`)
- **Vitest** (`@angular/build:unit-test`), *not* Karma/Jasmine
- **Plain CSS** (`src/styles.css`), no SCSS, no Angular Material, no CDK
- TypeScript 6.0, Prettier configured, npm as package manager

Tagus, by contrast, is **Angular 20 + zone.js + Angular Material 20 + SCSS + Karma**. The two
are not drop-in compatible. This gap drives several decisions below.

### 1.2 Architectural decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | **Keep Angular 22 standalone + zoneless.** Do not downgrade to match Tagus. | Tagus is a *design* reference; its code is ported, not consumed. Zoneless + signals is the current Angular direction and works fine with Material 20+. |
| D2 | **Remove SSR; ship a CSR SPA.** Delete `server.ts`, `main.server.ts`, `app.config.server.ts`, `app.routes.server.ts`; set `outputMode`/`ssr` out of `angular.json`. | Every route is behind a JWT held in browser storage. SSR gives zero SEO/TTFB value for an authenticated admin panel and actively complicates auth, `localStorage`, and tenant-header handling (Tagus itself has to guard every `localStorage` call with `isPlatformBrowser`). |
| D3 | **Add SCSS** and convert `styles.css` → `styles.scss`. | Tagus's entire design system is SCSS (`_form.scss`, `_sidebar.scss`, `_ui-kit.scss`, `_utilities.scss` + CSS custom properties). Porting is only practical in SCSS. |
| D4 | **Angular Material 20+ with `mat.theme()` M3 theming**, mirroring Tagus's `styles.scss`. | Tagus is Material-based; matching the primitive set is what makes the port faithful. |
| D5 | **One Angular app, four role areas** (`platform`, `tenant`, `vendor`, plus `auth`), each a lazy-loaded route tree with its own shell config. | The four backend guards are genuinely separate APIs with separate tokens. One app keeps shared code (tables, forms, resources) in one place; separate lazy trees keep bundles and nav honest. |
| D6 | **Signals for state; RxJS only at the HTTP/stream boundary.** `httpResource`/`resource` for reads where it fits, services returning signals for shared state. No NgRx. | The domain is CRUD-over-REST with per-screen state. A global store would be ceremony. |
| D7 | **All server access goes through a typed feature API service** that extends a generic `CrudApiService<T>`. Components never call `HttpClient` directly. | Mirrors the backend's Controller → Service → Repository discipline and makes the envelope/tenant/error handling exactly one code path. |
| D8 | **Vitest stays.** Do not port Tagus's Karma setup. | Already configured; faster; Angular 22's default. |
| D9 | **i18n: `@angular/localize` is not used.** Use a runtime translation service (`en`, `ar`) + RTL body class, mirroring Tagus's `isRTLEnabled` switch. | Backend is `en`/`ar` translatable with `{locale}.field` payloads; admins switch language at runtime, and build-time i18n would double every build. |
| D10 | **Bundle budgets must be raised** from the scaffold's 500 kB/1 MB initial. Target ≤ 700 kB initial warning / 1.5 MB error after Material + charts. | Material + ApexCharts + editor are heavy; lazy loading keeps per-area chunks small but the shared shell will exceed 500 kB. |

### 1.3 Layered view

```
┌──────────────────────────────────────────────────────────────┐
│ Feature components (smart)  — one folder per backend module   │
│   • inject feature API service + feature state (signals)      │
│   • no HttpClient, no direct storage access                   │
├──────────────────────────────────────────────────────────────┤
│ Shared UI (dumb)  — Tagus-derived presentational components   │
│   page-header, stat-card, data-table, filter-bar, form-field  │
│   wrappers, confirm-dialog, status-chip, empty/error states   │
├──────────────────────────────────────────────────────────────┤
│ Feature API services  — extend CrudApiService<T>              │
│   typed models, DTOs, enum maps, filter → query params        │
├──────────────────────────────────────────────────────────────┤
│ Core  — ApiClient, interceptors, auth/session, tenant context, │
│         permissions, guards, error/notification, config       │
├──────────────────────────────────────────────────────────────┤
│ HttpClient (fetch) → Laravel API (4 guard prefixes)           │
└──────────────────────────────────────────────────────────────┘
```

---

## 2. Recommended folder structure

```
src/
├── main.ts
├── styles.scss                     # ported from Tagus styles.scss (theme + globals)
├── styles/
│   ├── _tokens.scss                # CSS custom properties (Tagus palette, spacing, radius)
│   ├── _utilities.scss             # ported from Tagus _utilities.scss
│   ├── _form.scss                  # ported from Tagus _form.scss
│   ├── _ui-kit.scss                # ported from Tagus _ui-kit.scss
│   ├── _sidebar.scss               # ported from Tagus _sidebar.scss
│   ├── _tables.scss
│   └── _rtl.scss                   # RTL overrides (Tagus .rtl-enabled)
│
├── app/
│   ├── app.ts / app.html / app.scss        # root shell (theme classes only)
│   ├── app.config.ts                       # providers: router, http+interceptors, animations
│   ├── app.routes.ts                       # top-level lazy areas
│   │
│   ├── core/
│   │   ├── api/
│   │   │   ├── api-client.service.ts        # envelope unwrap, per-surface base URL
│   │   │   ├── crud-api.service.ts          # generic list/show/store/update/destroy/export
│   │   │   ├── api-surface.token.ts         # DI token: 'admin' | 'tenant' | 'vendor' | 'user'
│   │   │   └── query-params.util.ts         # filters → ?search=&isActive=&dateRange[from]=
│   │   ├── auth/
│   │   │   ├── auth.service.ts              # login/logout/refresh per surface
│   │   │   ├── session.store.ts             # signals: token, actor, role, permissions
│   │   │   ├── token.storage.ts             # single place that touches storage
│   │   │   └── auth.models.ts
│   │   ├── tenant/
│   │   │   ├── tenant-context.service.ts    # active workspace (vendor area only)
│   │   │   └── tenant-workspace.store.ts
│   │   ├── authorization/
│   │   │   ├── permission.service.ts        # has('orders.show'), hasAny, hasAll
│   │   │   └── has-permission.directive.ts  # *appHasPermission="'orders.create'"
│   │   ├── interceptors/
│   │   │   ├── auth-token.interceptor.ts
│   │   │   ├── tenant-header.interceptor.ts
│   │   │   ├── locale.interceptor.ts        # Accept-Language
│   │   │   ├── error.interceptor.ts         # 401/403/404/422/429/5xx policy
│   │   │   └── loading.interceptor.ts
│   │   ├── guards/
│   │   │   ├── auth.guard.ts
│   │   │   ├── guest.guard.ts
│   │   │   ├── permission.guard.ts
│   │   │   ├── workspace.guard.ts           # vendor: workspace selected?
│   │   │   └── unsaved-changes.guard.ts
│   │   ├── errors/                          # ApiError model, global error handler
│   │   ├── i18n/                            # translation service, locale + RTL switch
│   │   ├── config/                          # environment access, feature flags
│   │   └── models/                          # ApiResponse<T>, Paginated<T>, ApiError, enums base
│   │
│   ├── layout/
│   │   ├── dashboard-layout/                # Tagus shell: sidebar + header + outlet + footer
│   │   ├── auth-layout/                     # Tagus "blank-page" auth shell
│   │   ├── sidebar/                         # data-driven, permission-filtered
│   │   ├── header/                          # search, tenant switcher, notifications, profile
│   │   ├── footer/
│   │   ├── customizer/                      # ported Tagus theme customizer
│   │   ├── theme/theme.service.ts           # dark, sidebar-dark, RTL, card border, hide-sidebar
│   │   └── navigation/
│   │       ├── nav-item.model.ts
│   │       ├── platform-nav.ts              # nav definitions per area
│   │       ├── tenant-nav.ts
│   │       └── vendor-nav.ts
│   │
│   ├── shared/
│   │   ├── components/
│   │   │   ├── page-header/                 # Tagus breadcrumb card
│   │   │   ├── stat-card/                   # Tagus KPI tile
│   │   │   ├── data-table/                  # MatTable + paginator + sort + column defs
│   │   │   ├── filter-bar/
│   │   │   ├── confirm-dialog/
│   │   │   ├── form-dialog/
│   │   │   ├── status-chip/                 # enum → colored chip
│   │   │   ├── translatable-input/          # {locale}.name tabs (en/ar)
│   │   │   ├── image-upload/                # single/multi + presigned upload
│   │   │   ├── money/, empty-state/, error-state/, skeleton/
│   │   │   ├── export-button/               # POST export → job polling
│   │   │   ├── import-dialog/               # validate → import → poll
│   │   │   └── entity-select/               # list-dropdown backed autocomplete
│   │   ├── directives/  (has-permission, autofocus, debounce-input)
│   │   ├── pipes/       (enumLabel, money, dateTz, translate, safeUrl)
│   │   ├── validators/  (match-password, phone, tenant-scoped-uniqueness async)
│   │   └── charts/      (apex wrappers: area, bar, donut, radial)
│   │
│   ├── features/
│   │   ├── auth/                            # login/forgot/verify-otp/reset per surface
│   │   ├── platform/                        # admin-api area   (see §3.1)
│   │   ├── tenant/                          # tenant-api area  (see §3.2)
│   │   └── vendor/                          # vendor-api area  (see §3.3)
│   │
│   └── domain/                              # shared, surface-agnostic types
│       ├── enums/                           # int-backed enums mirrored from backend
│       └── models/                          # Product, Order, Tenant, Vendor, …
│
├── environments/
│   ├── environment.ts                       # apiBaseUrl, per-surface prefixes
│   └── environment.production.ts
└── public/                                  # logo, icons, fonts (Remixicon/flaticon from Tagus)
```

### Feature folder shape (repeat for every backend module)

```
features/tenant/products/
├── products.routes.ts                  # lazy child routes + permission data
├── services/product-api.service.ts     # extends CrudApiService<Product>
├── models/product.model.ts             # + product-filters.model.ts, product-payload.model.ts
├── pages/
│   ├── product-list/                   # data-table + filter-bar + export/import
│   ├── product-form/                   # create/edit (reactive form)
│   └── product-detail/
└── components/                         # variants-table, images-manager, price-tiers, …
```

**Naming rules:** files `kebab-case.role.ts` (`product-api.service.ts`, `product-list.component.ts`);
classes `PascalCase`; route paths kebab-case matching the backend resource (`tenant-vendors`,
`vendor-payout-accounts`) so URLs and permission keys stay legible next to each other.

---

## 3. Role-based dashboard areas

Four backend guards → three admin areas + one auth area. The customer (`user-api`) surface is
a **storefront**, not an admin dashboard — see [§3.4](#34-customeruser-surface-out-of-scope).

| Area | Guard | Base prefix | Route root | Tenant context |
|---|---|---|---|---|
| Platform Admin | `admin-api` | `/api/admin/v1/` | `/platform` | Central; cross-tenant by default, `tenantId` is a *filter*, not a header |
| Tenant Admin | `tenant-api` | `/api/tenant/v1/` | `/tenant` | Implicit — from the admin's own `tenant_id`; never sent |
| Vendor Admin | `vendor-api` | `/api/vendor/v1/` | `/vendor` | Explicit — `X-Tenant-ID` workspace, must be an approved `tenant_vendors` row |
| Auth | all | per surface | `/auth/:surface` | None |

### 3.1 Platform Admin (`/platform`)

Sees everything across every tenant. Nav groups (derived from the Admin Postman collection —
58 folders, ~255 requests):

- **Overview** — dashboard widgets, reports
- **Tenancy** — Tenants, Tenant Admins, Tenant Roles & Permissions, Tenant Branches, Tenant Settings, Tenant Suspension
- **Marketplace** — Vendors, Vendor Admins, Vendor Roles & Permissions, Tenant-Vendors (approval state machine), Vendor Documents, Vendor Payout Accounts, Vendor Addresses
- **Catalog oversight** — Products, Categories, Brands, Flash Sales, Banners, Coupons, Price Lists & User Groups (all cross-tenant, read/moderate)
- **Commerce oversight** — Orders, Payments, Refunds, Returns, Shipments, Shipping Providers, Inventory Balances
- **Finance** — Commissions, Settlements & Payouts, Wallet, Gift Cards, Loyalty
- **Platform** — Admins, Roles & Permissions, Users, Configs, Tags, Colors, Currencies, Geo (Countries/States/Cities), Feature Flags, Platform Settings
- **Ops** — Audit Logs, Webhooks (+ inbound receivers), Notifications, Search Query Log, Export/Import job polling, Import Templates
- **Support** — Contact Messages, Support Tickets, FAQs, CMS moderation, SEO oversight, Reviews

**Distinguishing UI needs:** a persistent tenant *filter* on cross-tenant lists (a query param,
rendered as a select fed by `GET /tenants/list-dropdown`), and a visible "cross-tenant" badge on
screens that aggregate across tenants so the operator is never confused about scope.

### 3.2 Tenant Admin (`/tenant`)

The largest area — the Tenant Postman collection has 85 folders. Nav groups:

- **Dashboard** — widgets, reports, audit logs
- **Catalog** — Products, Variants, Images, Attributes / Attribute Groups / Attribute Values, Categories, Brands, Taxes
- **Pricing** — Product Prices, Price Lists, User Groups, Coupons, Promotions, Flash Sales
- **Sales** — Orders, Payments, Payment Gateways, Refunds, Returns (RMA), Return Policy
- **Inventory** — Locations, Balances, Adjustments, Movements
- **Fulfillment** — Shipping Zones / Methods / Rates, Shipments, Shipment Labels, Shipping Providers, Rate Quotes
- **Marketplace** — Tenant-Vendors (approve/suspend/reject/commission), Vendor Addresses (RO), Vendor Payout Accounts (RO), Commissions, Commission Rules & Adjustments
- **Finance** — Settlements, Payouts, Settlement Settings, Wallet (accounts/adjustments/reconciliation/exports), Gift Cards & Policies
- **Customers** — Users, Loyalty (program/tiers/accounts/adjustments/reports), Reviews, Product Questions
- **Content** — CMS Pages / Menus / Content Blocks, Banners, FAQs, SEO, Storefront Settings, Recommendations
- **Store** — My Store, Branches, Settings, Staff (Tenant Admins), Roles & Permissions
- **Support** — Contact Messages, Support Tickets, Notifications, Search Query Log

**Distinguishing UI needs:** no tenant selector anywhere; the store name is shown in the header
as static context. Every create form omits `tenant_id` entirely.

### 3.3 Vendor Admin (`/vendor`)

Vendor Postman collection: 32 folders. Nav groups:

- **Dashboard** — widgets, reports
- **Catalog** — Products (own), Product Prices; Brands/Categories/Taxes/Currencies read-only
- **Inventory** — Balances, Adjustments (own)
- **Sales** — Orders, Shipments, Shipment Labels, Returns, Refunds
- **Finance** — Commissions, Settlements, Payouts, Payout Accounts
- **Organization** — Org Profile, Addresses, Documents, Staff, Staff Invites, Roles & Permissions
- **Support** — Reviews & Questions, Notifications, FAQs, Settings

**Distinguishing UI needs:** a **workspace switcher** is mandatory and always visible (see §5.3).
Every request in this area carries `X-Tenant-ID`, except the explicitly global surfaces
(`Auth`, `Area`/geo, `Currency`).

### 3.4 Customer/user surface (out of scope)

`user-api` is the shopper API (cart, checkout, wishlist, storefront catalog). It belongs to a
separate storefront application, not this dashboard. **DECISION:** exclude it. The only reason
this repo would ever call `user-api` is a preview/"impersonate" feature, which does not exist
in the backend today.

---

## 4. Authentication and authorization

### 4.1 What the backend actually does

Four independent JWT guards (`php-open-source-saver/jwt-auth`). Verified from
`Modules/Auth/App/Http/Controllers/*/AuthController.php`:

```
POST /api/admin/v1/auth/login    { identity, password }
  → 200 { success, statusCode, data: { admin: {...}, token, expires_in_minutes }, message }
POST /api/tenant/v1/auth/login   → data: { tenant_admin…, token, expires_in_minutes }
POST /api/vendor/v1/auth/login   → data: { vendor_admin: {...}, token, expires_in_minutes }
```

Login error codes are **normalized across all four guards**:

| Status | Meaning | UI treatment |
|---|---|---|
| 401 | Invalid credentials (also covers unknown identity — deliberate anti-enumeration) | Generic "invalid credentials" |
| 400 | Account blocked | Blocked message + support link |
| 403 | Account inactive | Inactive message |
| 429 | Temporarily blocked (too many attempts) | Cooldown message; disable submit |
| 422 | Validation | Field errors from `errors` |

Other auth endpoints per surface: `logout`, `refresh-token` (`/auth/token/refresh` on user),
`get-info`, `update-info`, `change-password` (`{ old_password, password, password_confirmation }`),
`forgot-password`, `resend-otp-code`, `verify-otp-code`, `reset-password` (`{ email, code, … }`),
`update-fcm-token`, `DELETE /me/account`.

> **`identity`, not `email`.** Login accepts email *or* username/phone in one `identity` field.
> Password reset uses **`code`**, not `otp`.

### 4.2 Permissions

RBAC is **custom** — not spatie, not Laravel policies. The permission list arrives with the
actor: `AdminResource.role` → `BaseRoleResource` exposes `{ id, name, description,
permission_type, permissions }`. `permission_type` is `all` or `custom`; when `all`, the actor
holds every permission.

Keys are `{resource-key}.{action}` — kebab-case resource, action in
`show | create | update | destroy | export` plus custom verbs
(`refunds.settle`, `payments.capture.confirm`, `search-query-log.show`).

```ts
// core/authorization/permission.service.ts
has(key: string): boolean {
  const role = this.session.actor()?.role;
  if (!role) return false;
  if (role.permission_type === 'all') return true;
  return role.permissions?.includes(key) ?? false;
}
```

Used in three places, all backed by the same service:

1. `permissionGuard` on routes (`data: { permission: 'orders.show' }`)
2. `*appHasPermission="'orders.create'"` structural directive on buttons/columns
3. `navItem.permission` filtering in the sidebar

> **Frontend permission checks are UX, not security.** The server re-checks every request via
> `permission:` / `tenantPermission:` / `vendorPermission:` middleware. Never treat a hidden
> button as an access control.

### 4.3 Token handling

**DECISION:** store tokens in `localStorage`, one key per surface
(`auth.admin.token`, `auth.tenant.token`, `auth.vendor.token`), all reads/writes funneled
through `TokenStorage`.

Rationale and its cost, stated plainly: the backend issues bearer JWTs in the response body,
not `HttpOnly` cookies, so the token *must* live somewhere JS can read — that is XSS-exposed by
construction. Mitigate with a strict CSP, no `innerHTML` of server content, and short-lived
tokens refreshed via `/auth/refresh-token`. Moving to cookie-based sessions would be a backend
change; log it as **OPEN-6**.

Three surfaces can be logged in simultaneously in one browser (separate keys, separate route
trees). That is intentional and matches the backend, where a vendor admin may even hold
multiple tokens for different tenants.

**Refresh strategy:** proactive — schedule a refresh at `expires_in_minutes − 2 min` while the
tab is active; on a 401 from a non-auth endpoint, attempt one refresh, replay the request once,
and hard-logout on failure. Queue concurrent 401s behind a single in-flight refresh.

### 4.4 Interceptor chain (order matters)

```
auth-token → tenant-header → locale → loading → error
```

| Interceptor | Behavior |
|---|---|
| `auth-token` | Adds `Authorization: Bearer <token>` for the surface the request targets (resolved from the request URL prefix, not from "current area"). Skips `/auth/login`, `/forgot-password`, `/reset-password`. |
| `tenant-header` | **Vendor surface only**: adds `X-Tenant-ID: <active workspace>`. Skips global vendor surfaces (`/auth`, `/countries`, `/states`, `/cities`, `/currencies`). Never adds the header on admin/tenant surfaces. |
| `locale` | `Accept-Language: en\|ar` from the i18n service. |
| `loading` | Increments/decrements a global request counter for the top progress bar; opt-out via a context token for background polls. |
| `error` | Maps the error envelope to `ApiError`; applies the status policy in §4.5. |

### 4.5 Error policy

| Status | Policy |
|---|---|
| 401 | One refresh + replay; else clear that surface's session and redirect to its login with `returnUrl` |
| 403 | Toast "You don't have permission" — do **not** log out |
| **404** | **Treat as "not found or not yours."** The backend returns 404 (never 403) for cross-tenant, cross-vendor, unapproved-workspace, and unknown-tenant cases. Show a not-found state; never imply the record exists elsewhere. |
| 422 | Map `errors: { field: [msg] }` onto the reactive form via `setErrors`; unmapped keys go to a form-level error summary |
| 429 | Toast with cooldown; disable submit |
| 5xx / network | Generic error state with retry; log to console (and to an error reporter if one is added) |

---

## 5. Tenant context handling

This is the part most likely to be got wrong. The rules below are transcribed from
`documentation/multitenancy.md`, not invented.

### 5.1 The invariants

1. `tenant_id` is **never** sent in a request body on tenant/vendor/user surfaces. The server
   derives it from the guard. Any form that collects it there is a bug.
2. On the **admin** surface, `tenant_id` *is* a legitimate body field on create
   (e.g. `POST /users`, `POST /faqs`, `POST /category/categories`) and a legitimate **query
   filter** (`?tenantId=`) on cross-tenant lists — because the platform admin is central.
3. `X-Tenant-ID` is used by exactly two callers: the **vendor portal** (workspace selection) and
   **guest storefront** requests on `user-api`. This dashboard only ever uses the first.
4. Cross-tenant failure is a **404**, uniformly — missing, malformed, unknown, suspended,
   non-member, unapproved-vendor, claim-mismatch. The UI must not distinguish them.

### 5.2 Per-area behavior

| Area | Tenant source | Header | Selector in UI |
|---|---|---|---|
| Platform | none (central); `?tenantId=` filter where offered | none | Optional **filter** dropdown on cross-tenant lists |
| Tenant | server-side from the tenant admin's own record | none | none — display store name only |
| Vendor | `X-Tenant-ID` chosen by the vendor admin | **required** on all non-global routes | **Mandatory switcher** in header |

### 5.3 Vendor workspace switching

State lives in `TenantWorkspaceStore` (signal + `localStorage` key `vendor.workspace.tenantId`).

Flow:

1. After vendor login, resolve the list of approved workspaces (**OPEN-1** — see below).
2. If exactly one → auto-select. If several → show a workspace-picker page before the dashboard.
3. `workspaceGuard` blocks every `/vendor/**` route (except the picker and profile/auth) until a
   workspace is set.
4. On switch: set the new id, **clear all cached feature state and in-flight requests**, and
   re-navigate to `/vendor` (a full state reset, not a silent refetch — stale cross-workspace
   data on screen would be a real isolation defect in the UI layer).
5. If any vendor request 404s in a way consistent with workspace revocation (approval
   suspended/rejected while the session is open), clear the workspace and return to the picker
   with a neutral message.

> **OPEN-1 — there is no vendor endpoint that lists approved workspaces.** Verified against
> `Modules/Vendor/routes/vendor-api.php` and `Modules/VendorAdmin/routes/vendor-api.php`: the
> vendor surface exposes `vendors/me`, addresses, documents, payout accounts, staff, roles,
> permissions — and nothing returning the `tenant_vendors` rows for the acting vendor. Vendor
> `/auth/login` also takes only `{ identity, password }` (confirmed in
> `VendorAdminLoginRequest`), despite `ai-context.md` stating "vendor login requires
> `tenant_id`". **This must be resolved before Phase 6.** Options, in preference order:
> (a) backend adds `GET /api/vendor/v1/workspaces` returning approved tenants;
> (b) login response includes an `approved_tenants[]` array;
> (c) interim stopgap — manual tenant-id entry on the picker screen (ugly, but unblocks work).
> Do **not** build (c) as the permanent design.

### 5.4 Guardrails to enforce in review

- No component may read or write the tenant id directly — only `TenantContextService`.
- Only `tenant-header.interceptor.ts` may set `X-Tenant-ID`. Grep for the literal in review; one
  match is correct.
- Tenant/vendor create-forms must not contain a `tenant_id` control. Add an ESLint rule or a
  review checklist item.

---

## 6. API integration strategy

### 6.1 Response envelope

Every response uses `ApiResponseTrait`:

```jsonc
// success
{ "success": true, "statusCode": 200, "data": { }, "message": "optional" }
// paginated list
{ "success": true, "statusCode": 200,
  "data": { "items": [], "pagination": { "total": 100, "per_page": 15, "current_page": 1, "last_page": 7 } } }
// error
{ "success": false, "statusCode": 422, "message": "Validation failed", "errors": { "field": ["message"] } }
```

```ts
export interface ApiResponse<T> { success: boolean; statusCode: number; data: T; message?: string; }
export interface Pagination { total: number; per_page: number; current_page: number; last_page: number; }
export interface Paginated<T> { items: T[]; pagination: Pagination; }
export interface ApiError { statusCode: number; message: string; errors?: Record<string, string[]>; }
```

`ApiClient` unwraps `data` so feature services never see the envelope; the raw envelope stays
available for the rare endpoint that needs `message`.

### 6.2 Base URLs

```ts
export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:8000/api',
  surfaces: { admin: '/admin/v1', tenant: '/tenant/v1', vendor: '/vendor/v1', user: '/user/v1' },
};
```

The surface is selected per feature service (an injected `API_SURFACE` token on the area's route
providers), so a `/platform/**` service can never accidentally hit `/tenant/v1`.

### 6.3 Generic CRUD service

Backed by the backend's uniform list signature
(`list(filters, with, selected, withCount, perPage=15)` behind eloquentfilter):

```ts
export abstract class CrudApiService<T, TPayload = Partial<T>, TFilters = Record<string, unknown>> {
  protected abstract readonly path: string;              // e.g. 'products'
  list(filters?: TFilters, page = 1, perPage = 15): Observable<Paginated<T>>
  listDropdown(): Observable<Array<{ id: number; name: string }>>   // where the backend offers /list-dropdown
  show(id: number): Observable<T>
  store(payload: TPayload): Observable<T>
  update(id: number, payload: TPayload): Observable<T>
  destroy(id: number): Observable<void>
  toggle(id: number, action: string): Observable<T>       // toggle-is-active, approve, suspend, …
  export(filters?: TFilters): Observable<{ job_id: number }>
  import(file: File, validateOnly = false): Observable<ImportResult>
}
```

### 6.4 Conventions the client must respect

| Backend convention | Frontend handling |
|---|---|
| **Int-backed enums**, first value `1`, `0` is never valid | Mirror each enum as a TS const object + `label` map in `domain/enums/`. Never hardcode raw ints in templates — use `statusChip` / `enumLabel`. |
| **Booleans persisted as `0`/`1` tinyint** | `is_active` etc. are `0 \| 1` in payloads; convert at the DTO boundary, never in the template. |
| **Translatable models** take `{locale}.name`, `{locale}.description` for `en` + `ar` | `TranslatableInput` builds `{ en: {...}, ar: {...} }`; all locales required where the backend requires them. |
| **Money is `DECIMAL(10,2)`** | Handle as **string** end-to-end. Never `parseFloat` for arithmetic; format for display only. |
| **File uploads** are multipart (`image`, `path`, `proof`) | `FormData`; never set `Content-Type` manually. Some flows use `POST /presigned-upload` with `upload_group_uuid` + `model` — use it where the backend expects it. |
| **Slugs are server-generated** (`eloquent-sluggable`) on Brand etc. | Never send `slug` where the backend generates it. |
| **Filters** are camelCase query params (`?search=&isActive=&tenantId=&dateRange[from]=`) | `query-params.util.ts` serializes; drop `null`/`''`/`undefined` rather than sending empty values. |
| **Long-running work is queued** (exports, imports, reindex) | `POST .../export` returns a job; poll the Export/Import Job Polling endpoints and show progress. Never block the UI. |
| **Route-name/permission symmetry** (`tenant-api.users.store` ↔ `users.create`) | Keep the frontend feature folder, route path, and permission key spelled identically to the backend resource. |

### 6.5 Caching and refetching

- Reference/lookup data (countries, states, cities, currencies, colors, tags, configs,
  `list-dropdown` calls) — cache in memory per session (`shareReplay(1)` in the service).
  **Vendor-area caches are keyed by workspace and cleared on switch.**
- Entity lists — no cache; refetch on navigation and after mutation.
- Cascading geo selects (country → state → city) use the dedicated
  `/states/country/{id}` and `/cities/state/{id}` endpoints.

---

## 7. Route structure and guards

### 7.1 Top level

```ts
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'platform' },
  { path: 'auth', loadChildren: () => import('./features/auth/auth.routes') },
  { path: 'platform', canMatch: [authGuard('admin')],
    loadChildren: () => import('./features/platform/platform.routes') },
  { path: 'tenant',   canMatch: [authGuard('tenant')],
    loadChildren: () => import('./features/tenant/tenant.routes') },
  { path: 'vendor',   canMatch: [authGuard('vendor'), workspaceGuard],
    loadChildren: () => import('./features/vendor/vendor.routes') },
  { path: 'forbidden', loadComponent: … },
  { path: '**', loadComponent: () => NotFoundComponent },
];
```

`/auth` children: `admin/login`, `tenant/login`, `vendor/login`, plus per-surface
`forgot-password`, `verify-code`, `reset-password`, and `logout`. Each is `canMatch: [guestGuard]`.

### 7.2 Area routes

```ts
// features/tenant/tenant.routes.ts
export default [{
  path: '', component: DashboardLayoutComponent,
  providers: [{ provide: API_SURFACE, useValue: 'tenant' }, provideTenantNav()],
  children: [
    { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    { path: 'dashboard', loadComponent: … },
    { path: 'products',
      data: { permission: 'products.show', breadcrumb: 'Products' },
      canMatch: [permissionGuard],
      loadChildren: () => import('./products/products.routes') },
    …
  ],
}] satisfies Routes;
```

Feature child routes follow one shape:

```
''            → list      (permission: '<resource>.show')
'create'      → form      (permission: '<resource>.create')
':id'         → detail    (permission: '<resource>.show')
':id/edit'    → form      (permission: '<resource>.update', canDeactivate: unsavedChangesGuard)
```

### 7.3 Guards

| Guard | Type | Behavior |
|---|---|---|
| `authGuard(surface)` | `CanMatch` | Valid token for that surface, else `/auth/<surface>/login?returnUrl=…` |
| `guestGuard` | `CanMatch` | Already authenticated → that surface's dashboard |
| `permissionGuard` | `CanMatch` | `route.data.permission` (string or string[]) against `PermissionService`; fail → `/forbidden` |
| `workspaceGuard` | `CanMatch` | Vendor only; no workspace → `/vendor/workspace` picker |
| `unsavedChangesGuard` | `CanDeactivate` | Dirty reactive form → confirm dialog |

Route `data` carries `{ permission, breadcrumb, title }`; the layout reads it for the Tagus
page-header/breadcrumb card and `Title` service.

---

## 8. UI design system — Tagus

### 8.0 Licensing and how to use Tagus

Tagus is a ThemeForest item. Under the standard Regular License it may be used in **one**
end product; the license does not permit redistributing the template source as source.
Practical rules for this repo:

- ✅ Port markup/SCSS/component patterns **into** this application as first-party code.
- ✅ Keep the purchase record/license key in a private location and reference it (not the key
  itself) in `documentation/design-system.md`.
- ❌ Do **not** commit the unmodified `tagus/` folder into this repo, and do not publish the
  template source (including in a public repository) as a distributable package.
- ❌ Do not copy the demo's stock photography or third-party demo content into production.
- ⚠️ Verify the exact license variant purchased before the repo is made public. Recorded as
  **OPEN-7**.

### 8.1 Design tokens (from Tagus `styles.scss`)

```scss
:root {
  --fontFamily: 'Open Sans', sans-serif;
  --headingFontFamily: 'Raleway', sans-serif;
  --heraBlueColor:  #757fef;   /* primary   */
  --aareRiverColor: #00b69b;   /* success   */
  --blackColor:     #260944;   /* headings  */
  --paragraphColor: #5b5b98;   /* body text */
  --whiteColor:     #ffffff;
  --fontSize: 15px;
  --transition: .5s;
  --borderBoxShadow: rgba(0,0,0,.05) 0 6px 24px 0, rgba(0,0,0,.08) 0 0 0 1px;
}
```

Body background `#f5f5f5`. Headings h1 38 / h2 30 / h3 26 / h4 22 / h5 18 / h6 14 px, weight 700,
Raleway. Angular Material M3 theme via `mat.theme()` with `primary: mat.$azure-palette`,
`tertiary: mat.$blue-palette`, `typography: Open Sans`, `density: 0`.

**Extend, don't replace:** add semantic tokens the commerce domain needs
(`--warningColor`, `--dangerColor`, `--infoColor`, status-chip backgrounds) alongside Tagus's,
in `styles/_tokens.scss`.

### 8.2 Layout shell (from Tagus `app.html`)

```html
<div class="app-shell" [class.card-borderd-theme]="…" [class.card-border-radius]="…"
     [class.rtl-enabled]="…">
  <app-sidebar />
  <div class="main-content d-flex flex-column" [class.active]="isToggled"
       [class.right-sidebar]="…" [class.hide-sidebar]="…">
    <app-header />
    <router-outlet />
    <div class="flex-grow-1"></div>
    <app-footer />
  </div>
  <app-customizer />
</div>
```

The auth routes use Tagus's `blank-page` variant (no sidebar/header). In Tagus this is a long
hardcoded `router.url` check — **replace it with `route.data.layout: 'blank'`** or a separate
`AuthLayoutComponent`. That is the one place worth deliberately improving on the template.

### 8.3 Behaviors to port

| Behavior | Tagus source | Port note |
|---|---|---|
| Sidebar collapse/expand | `ToggleService` (BehaviorSubject) + `.active` classes | Convert to a signal in `ThemeService` |
| Dark theme | `body.dark-theme` class, persisted in `localStorage` | Keep; also honor `prefers-color-scheme` on first visit |
| Sidebar-dark / header-dark / right-sidebar / hide-sidebar / card-border / card-radius | `CustomizerSettingsService` | Port all; they're cheap and users expect the customizer |
| RTL | `.rtl-enabled` + body class | Wire to the language switcher so `ar` ⇒ RTL automatically |
| Accordion sidebar nav | `mat-accordion` + `mat-expansion-panel` + `routerLinkActive` | **Rebuild data-driven** from `NavItem[]` with permission filtering — do not hand-write 900 lines of nav HTML |
| Scroll-to-top on navigation | `ViewportScroller` in `App` constructor | Port as-is; use `withInMemoryScrolling` in `provideRouter` instead |
| Custom scrollbar | `ngx-scrollbar` | Optional; drop if it fights zoneless |

### 8.4 Component mapping

| Need | Tagus reference | Build as |
|---|---|---|
| KPI tiles | `dashboard/ecommerce` stat cards | `<app-stat-card>` (title, value, delta, icon, trend) |
| Data table | `tables/data-table` (MatTable + MatPaginator) | `<app-data-table>` — **server-side** pagination/sort/filter driven by `Paginated<T>`; Tagus's demo is client-side, do not copy that part |
| Simple table | `tables/basic-table` | Same component, `simple` mode |
| Forms | `forms/basic-form`, `wizard-form`, `advanced-form` | Reactive forms + `_form.scss`; wizard = `MatStepper` (checkout-ish flows, product create) |
| Rich text | `ngx-editor` / `ngx-quill` | Pick **one** — recommend `ngx-quill` — for CMS pages, product descriptions |
| File upload | `forms/file-uploader` (`@iplab/ngx-file-upload`) | `<app-image-upload>` wrapping multipart + presigned upload |
| Charts | `charts/apexcharts` (`ng-apexcharts`), `charts/chartjs` | **Standardize on ApexCharts only.** Shipping both is dead weight. |
| Dialogs | `ui-kit/dialog` (`MatDialog`) | `<app-confirm-dialog>`, `<app-form-dialog>` |
| Chips/badges | `ui-kit/chips`, `badges` | `<app-status-chip>` driven by enum maps |
| Date range | `ui-kit/datepicker` + `material-moment-adapter` | Backend expects `dateRange[from]`/`dateRange[to]`. **Replace moment with `date-fns` or the native adapter** — moment is legacy. |
| Notifications panel | `pages/notifications`, header menu | Header bell + `/notifications` page per area |
| Profile/account/security | `pages/{profile,account,security}` | Per-area "My profile", change password, FCM/devices |
| Invoice view | `invoice/` | Order detail / settlement statement printing |
| Empty/error/404/500 | `common/not-found`, `internal-error` | `<app-empty-state>`, `<app-error-state>` |
| Icons | Remixicon + flaticon + Material Symbols | **Pick two max** — Material Symbols + Remixicon. Drop flaticon. |

### 8.5 Dashboard screens to model on Tagus

- Platform overview → Tagus **eCommerce** + **SaaS App** dashboards (KPI row, revenue area chart, recent orders table, top products)
- Tenant overview → Tagus **eCommerce** dashboard
- Vendor overview → Tagus **eCommerce** dashboard, trimmed to own-vendor KPIs
- Support screens → Tagus **Help/Support Desk** dashboard
- Product create/edit → Tagus `pages/ecommerce-page/create-product`
- Order detail → Tagus `products-order-details`
- Customer list → Tagus `products-customers`
- Vendor list → Tagus `product-sellers`

### 8.6 Responsive and accessibility

- Breakpoints follow Tagus: sidebar auto-collapses < 1200 px, becomes an overlay drawer
  < 992 px; header search collapses to an icon < 768 px.
- Tables below `md` switch to a stacked card list rather than horizontal scroll.
- Accessibility is where Tagus needs supplementing, not copying: enforce visible focus rings,
  `aria-current` on active nav, labels on every `mat-form-field`, dialog focus trapping (CDK
  gives this), announced toasts (`LiveAnnouncer`), and ≥ 4.5:1 contrast — verify the
  `#5b5b98`-on-white body text and the chip colors specifically.

---

## 9. Core building blocks (checklist)

**Layouts:** `DashboardLayout`, `AuthLayout`, `Sidebar`, `Header`, `Footer`, `Customizer`,
`Breadcrumb/PageHeader`.

**Shared components:** `data-table`, `filter-bar`, `stat-card`, `confirm-dialog`, `form-dialog`,
`status-chip`, `translatable-input`, `image-upload`, `entity-select`, `date-range-picker`,
`money`, `empty-state`, `error-state`, `skeleton`, `export-button`, `import-dialog`,
`permission-hidden`, chart wrappers.

**Services:** `ApiClient`, `CrudApiService`, `AuthService`, `SessionStore`, `TokenStorage`,
`PermissionService`, `TenantContextService`, `TenantWorkspaceStore`, `ThemeService`,
`NavigationService`, `NotificationService` (toasts), `I18nService`, `LoadingService`,
`ConfirmService`, `FileUploadService`, `JobPollingService`, `BreadcrumbService`.

**Interceptors:** `auth-token`, `tenant-header`, `locale`, `loading`, `error`.

**Guards:** `authGuard`, `guestGuard`, `permissionGuard`, `workspaceGuard`, `unsavedChangesGuard`.

**Models:** `ApiResponse<T>`, `Paginated<T>`, `Pagination`, `ApiError`, `NavItem`,
`TableColumn<T>`, `FilterDefinition`, `SelectOption`, `Translatable<T>`, plus one model +
filters + payload type per backend resource.

**Enums to mirror** (int-backed, from the backend — verify each against its module doc before
use): `TenantVendorStatus` (1 pending, 2 approved, 3 suspended, 4 rejected),
`ContactMessageStatus` (1 new, 2 in_review, 3 replied, 4 closed),
`SupportTicketStatus` (1 submitted, 2 reviewing, 3 resolved, 4 rejected),
`SupportTicketPriority` (1 low, 2 normal, 3 high, 4 urgent),
`NotificationUserType` (1 customer, 2 tenant_admin, 3 admin, 4 vendor_admin),
plus order/payment/refund/return/shipment/commission/settlement statuses — **read each module's
doc; do not assume the numbering.**

---

## 10. Feature/module breakdown

Legend for backend status (from `documentation/README.md` Module Status Matrix, verified
2026-08-15): **A** = Active/Implemented, **S** = Scaffolded (no usable API), **P** = Planned,
**D** = Deferred.

> ⚠️ Two sources disagree in the backend repo: `api-reference.md`'s "Planned API surface"
> section still lists modules the Postman collections already cover (Coupon, CMS, Loyalty,
> Wallet, Reports, Dashboard, …). **Before starting any feature, verify against
> `Modules/<Name>/routes/*.php` and run `php artisan route:list`.** This is **OPEN-2**.

| # | Feature | Backend | Platform | Tenant | Vendor | Notes |
|---|---|---|---|---|---|---|
| 1 | Auth (4 surfaces) | A | ✅ | ✅ | ✅ | login, forgot/otp/reset, change password, profile, FCM |
| 2 | Admins + Roles/Permissions | A | ✅ | — | — | permission matrix editor |
| 3 | Tenants + Branches + Working hours + Owners | A | ✅ | own only | — | translatable, import/export |
| 4 | Tenant Admins + Tenant Roles | A | ✅ | ✅ | — | |
| 5 | Users (customers) | A | ✅ | ✅ | — | toggle-active, restore, import/export |
| 6 | Vendors + Documents + Payout accounts + Addresses | A | ✅ | RO | self | payout ref masked in lists |
| 7 | Tenant-Vendors (approval state machine) | A | ✅ | ✅ | — | approve/suspend/reject/pending/commission; invalid edge = 422 |
| 8 | Vendor Admins / Staff / Invites / Vendor Roles | A | ✅ | — | ✅ | |
| 9 | Geo (Country/State/City) | A | ✅ | RO | RO | cascading selects, translatable |
| 10 | Core (configs, tags, colors, import templates, presigned upload) | A | ✅ | RO | RO | |
| 11 | Currency | A | ✅ | RO | RO | |
| 12 | Tax | A | ✅ | ✅ | RO | |
| 13 | Category (tree) | A | ✅ | ✅ | RO | recursive tree UI, drag-reorder |
| 14 | Brand | A | ✅ | ✅ | RO | server-generated slug |
| 15 | Product (+ variants, images, attributes) | A | RO | ✅ | own | largest feature; wizard form |
| 16 | Search + Query Log | A | ✅ | ✅ | — | zero-results report |
| 17 | Inventory (locations/balances/adjustments/movements) | A | RO | ✅ | own | |
| 18 | Cart / Wishlist | A | — | — | — | user-api only → out of scope |
| 19 | Order | A | RO | ✅ | own | state machine, immutable snapshots |
| 20 | Payment + Gateways | A | RO | ✅ | — | manual approve/reject, proof review |
| 21 | Refund | A (open audit) | RO | ✅ | RO | preview → create → settle/withdraw |
| 22 | Shipping (zones/methods/rates/shipments/labels) | A | RO | ✅ | own | |
| 23 | Shipping Provider | A | ✅ | ✅ | — | |
| 24 | Commission (+ rules, adjustments) | A | RO | ✅ | RO | |
| 25 | Banner | A | RO | ✅ | — | placements |
| 26 | FlashSale (+ products) | A | RO | ✅ | — | |
| 27 | FAQs + Categories | A | ✅ | ✅ | RO | reorder |
| 28 | ContactMessage | A | ✅ | ✅ | — | status workflow |
| 29 | SupportTicket | A | ✅ | ✅ | — | messages, attachments |
| 30 | Notification (inbox, topics, subscriptions, broadcast) | A | ✅ | ✅ | ✅ | admin can broadcast by `user_type` |
| 31 | AuditLog | A | ✅ | ✅ | — | |
| 32 | Webhook (+ deliveries, receivers) | A | ✅ | ✅ | — | signature/replay UI |
| 33 | Settings (platform/tenant/vendor) | A | ✅ | ✅ | ✅ | dynamic keyed forms |
| 34 | Pricing / Product Prices | S* | RO | ✅ | own | *Postman covers it — verify |
| 35 | Price List + User Groups | S* | RO | ✅ | — | |
| 36 | Coupon | S* | ✅ | ✅ | — | |
| 37 | Promotion | S* | — | ✅ | — | |
| 38 | CMS (pages/menus/blocks) | S* | ✅ | ✅ | — | rich text editor |
| 39 | Review + Questions + Settings | S* | RO | ✅ | RO | moderation queue |
| 40 | OrderReturn (RMA) | S* | RO | ✅ | RO | eligibility → preview → approve/receive/restock/refund |
| 41 | Loyalty (program/tiers/accounts/adjustments/reports) | S* | RO | ✅ | — | |
| 42 | Wallet (accounts/adjustments/reconciliation/exports) | S* | RO | ✅ | — | active backend spec `061-wallet` |
| 43 | GiftCard + Policies | S* | ✅ | ✅ | — | |
| 44 | SettlementPayout (+ settings) | S* | ✅ | ✅ | RO | |
| 45 | Reports | S* | ✅ | ✅ | ✅ | |
| 46 | Dashboard widgets | S* | ✅ | ✅ | ✅ | |
| 47 | SEO | S* | ✅ | ✅ | — | |
| 48 | Storefront Settings | S* | ✅ | ✅ | — | |
| 49 | Feature Flags | A | ✅ | — | — | |
| 50 | Invoice | P | — | — | — | backend spec `076-invoice`; not built |
| 51 | Subscription (tenant SaaS billing) | P | — | — | — | not built |
| 52 | RecommendationEngine | D/S* | — | ✅ | — | curation only |

RO = read-only oversight screens. `S*` = scaffolded per the status matrix **but present in the
Postman collection** — verify before building.

---

## 11. Implementation phases

Dependency-ordered. Each phase ends with a demoable increment.

### Phase 0 — Project setup (foundation)
1. Remove SSR (D2): delete `server.ts`, `main.server.ts`, `app.config.server.ts`,
   `app.routes.server.ts`; drop `ssr`/`outputMode`/`server` from `angular.json`; remove
   `@angular/ssr`, `@angular/platform-server`, `express`.
2. Add `@angular/material`, `@angular/cdk`, `sass`, `ng-apexcharts`/`apexcharts`, `remixicon`,
   `ngx-quill`, `date-fns`.
3. `styles.css` → `styles.scss`; wire `mat.theme()`; port Tagus tokens, `_utilities`, `_form`,
   `_ui-kit`, `_sidebar`.
4. Raise bundle budgets (D10). Add ESLint + Prettier + `husky`/`lint-staged`. Path aliases
   (`@core/*`, `@shared/*`, `@features/*`, `@domain/*`).
5. `environments/`, `ApiResponse`/`Paginated`/`ApiError` models, folder skeleton.

**Exit:** app boots with a themed blank page; `npm run build` and `npm test` are green.

### Phase 1 — Core infrastructure
`ApiClient`, `CrudApiService`, `query-params.util`, all five interceptors, `TokenStorage`,
`SessionStore`, `AuthService`, `PermissionService` + directive, all guards, `LoadingService`,
`NotificationService`, `I18nService` + RTL, global error handler.
**Exit:** unit-tested core with a mocked backend; no UI yet.

### Phase 2 — Layout & design system
`DashboardLayout`, `AuthLayout`, data-driven `Sidebar`, `Header`, `Footer`, `Customizer`,
`ThemeService`, `PageHeader`/breadcrumbs, `data-table`, `filter-bar`, `stat-card`,
`confirm-dialog`, `status-chip`, `empty/error/skeleton` states.
**Exit:** a static "kitchen sink" route renders every shared component in light/dark/RTL.

### Phase 3 — Auth flows (all surfaces)
Login × 3, forgot/resend/verify-code/reset, change password, logout, refresh scheduling,
session restore on reload, `returnUrl` handling, the full error-code table from §4.1.
**Exit:** real login against a local backend for admin, tenant, and vendor.

### Phase 4 — Platform Admin core
Dashboard shell, Admins, Roles & Permissions (matrix editor), Tenants (+branches, working
hours, owners), Tenant Admins, Tenant Roles, Users, Geo, Core config/tags/colors, Currencies,
notifications, profile/account/security. Establishes the **CRUD blueprint** —
list + filter + create/edit + delete + toggle + export/import + job polling.
**Exit:** platform admin can operate the identity/tenancy surface end to end.

### Phase 5 — Tenant Admin core
My Store, Branches, Staff, Roles, Users, Settings, FAQs, Contact Messages, Support Tickets,
Taxes, Categories, Brands.
**Exit:** tenant admin can run their store's foundation data.

### Phase 6 — Vendor portal core ⛔ *blocked by OPEN-1*
Workspace picker + switcher + `workspaceGuard` + header integration, org profile, addresses,
documents, payout accounts, staff, invites, roles.
**Exit:** vendor admin logs in, picks a workspace, and switching provably resets all state.

### Phase 7 — Catalog
Products (list/create/edit with variants, images, attributes), Attributes/Groups/Values,
Categories tree UI, Search + query log; vendor-owned product screens; platform product
moderation.
**Exit:** a product can be created on tenant *and* vendor surfaces.

### Phase 8 — Pricing & merchandising
Product Prices, Price Lists, User Groups, Coupons, Promotions, Flash Sales, Banners.

### Phase 9 — Commerce
Inventory (locations/balances/adjustments/movements), Orders (all three surfaces), order detail
with items/addresses/timeline.

### Phase 10 — Money
Payments + gateways + manual approval, Refunds (preview → create → settle/withdraw), Returns
(RMA), Commissions, Wallet, Gift Cards.

### Phase 11 — Fulfillment
Shipping zones/methods/rates, Shipments, Labels, Providers, Rate quotes.

### Phase 12 — Content & trust
CMS pages/menus/blocks, Reviews & Questions moderation, SEO, Storefront settings, Loyalty.

### Phase 13 — Analytics & operations
Dashboard widgets (real data replacing Phase 4 placeholders), Reports, Settlements & Payouts,
Audit Logs, Webhooks, Feature Flags, Export/Import job center.

### Phase 14 — Hardening
Accessibility audit, performance/bundle audit, e2e coverage of critical paths, error/empty-state
sweep, i18n `ar` completeness + RTL QA, security review (CSP, XSS, token handling),
documentation completion.

---

## 12. Testing and validation

### 12.1 Layers

| Layer | Tool | Scope | Target |
|---|---|---|---|
| Unit | Vitest + `TestBed` | services, guards, interceptors, pipes, validators, stores | ≥ 80 % on `core/` |
| Component | Vitest + Testing Library-style DOM queries | shared components, forms, tables | ≥ 60 % on `shared/` |
| Integration | Vitest + `provideHttpClientTesting` | feature service ↔ API contract (envelope, params, headers) | every feature service |
| E2E | Playwright *(to add)* | login per surface, CRUD happy path, workspace switching, permission hiding | critical paths |
| Contract | script comparing feature-service paths against `php artisan route:list --json` | drift detection | CI, non-blocking at first |

### 12.2 Non-negotiable test cases

**Tenant isolation**
- `X-Tenant-ID` is present on vendor requests and **absent** on admin/tenant requests.
- Global vendor routes (`/auth`, geo, currency) do **not** receive the header.
- Switching workspace clears cached state — assert a stale-data-free refetch.
- A 404 renders "not found", never "forbidden", and never logs the user out.

**Auth**
- Each login error status maps to its message (401/400/403/429/422).
- 401 on a data endpoint triggers exactly one refresh and one replay; concurrent 401s share it.
- Three surfaces logged in simultaneously do not leak tokens across each other.
- Session survives reload; expired token on reload redirects to the correct login.

**Authorization**
- `permission_type: 'all'` grants everything; `'custom'` respects the array.
- Nav items and action buttons hide without the key; a direct URL hits `permissionGuard`.

**API contract**
- Envelope unwrapping for success, paginated, and error shapes.
- Filter serialization drops empty values and encodes `dateRange[from]` correctly.
- `{locale}.field` payload construction for `en` + `ar`.
- Money never passes through a float.

### 12.3 Manual validation checklist per feature
Light + dark + RTL · mobile/tablet/desktop · empty / loading / error / no-permission states ·
422 field mapping · unsaved-changes prompt · pagination + sort + filter round-trip ·
export/import job polling · keyboard-only navigation.

---

## 13. Documentation to create in this repo

All under `documentation/`. This file is #1.

| File | Purpose |
|---|---|
| `frontend-implementation-plan.md` | **This document** — the master plan |
| `README.md` (repo root) | Setup, scripts, environment config, backend prerequisites |
| `architecture.md` | Layers, folder structure, data flow, state strategy, decision log (D1–D10 + additions) |
| `design-system.md` | Tokens, typography, spacing, color/status semantics, component catalog, Tagus provenance + license note |
| `api-integration.md` | Envelope, base URLs, `CrudApiService` usage, filters, uploads, job polling, error policy |
| `authentication.md` | Guards, token lifecycle, refresh, multi-surface sessions, permission model |
| `multitenancy-frontend.md` | Tenant rules mirrored from the backend, `X-Tenant-ID` policy, workspace switching, the guardrails in §5.4 |
| `routing.md` | Route map per area, guard matrix, route `data` conventions |
| `component-library.md` | Shared component APIs (inputs/outputs/slots) with usage examples |
| `state-management.md` | Signal patterns, caching rules, cache invalidation on workspace switch |
| `i18n-rtl.md` | Locale switching, translation keys, RTL rules, translatable payloads |
| `testing.md` | Strategy, tooling, required cases, fixtures/mocks |
| `contributing.md` | Branching, commits, PR checklist, code review rules (incl. tenant guardrails) |
| `features/<module>.md` | One per implemented feature: endpoints used, permissions, screens, models, enums |
| `CHANGELOG.md` | Release notes |
| `AGENTS.md` / `CLAUDE.md` (repo root) | Agent-facing conventions, mirroring the backend's pattern |

---

## 14. Risks, assumptions, and open questions

### 14.1 Assumptions (state them; correct them if wrong)

| # | Assumption |
|---|---|
| A1 | The dashboard serves platform admin, tenant admin, and vendor admin only; the customer storefront is a separate app. |
| A2 | The backend is reachable at a single origin per environment with CORS configured for the dashboard origin, including the `X-Tenant-ID` and `Authorization` headers and preflight. |
| A3 | JWTs arrive in the response body (confirmed) and there is no cookie-based session option. |
| A4 | The role object on the actor (`permission_type` + `permissions[]`) is the complete client-side permission source; there is no separate "my permissions" endpoint per surface beyond `GET /permissions` (which lists *available* keys, not the actor's). |
| A5 | Supported locales are `en` and `ar` only. |
| A6 | Pagination is always the `{ items, pagination }` shape on list endpoints. |
| A7 | Export/import job polling endpoints exist under the Admin/Tenant surfaces as the Postman collections show ("Export/Import Job Polling", 15 requests). |

### 14.2 Open questions (must be answered before the dependent phase)

| # | Question | Blocks |
|---|---|---|
| **OPEN-1** | How does a vendor admin discover their approved tenant workspaces? No such endpoint exists on `vendor-api`, and vendor login takes only `{identity, password}` despite docs claiming a `tenant_id` is required. | **Phase 6** |
| **OPEN-2** | Which "Scaffolded" modules actually have live routes? `api-reference.md`, the status matrix, and the Postman collections disagree (Coupon, CMS, Loyalty, Wallet, Reports, Dashboard, Pricing, SEO, …). Need one authoritative `php artisan route:list` dump. | Phases 8–13 |
| **OPEN-3** | Exact int values for every commerce enum (order, payment, refund, return, shipment, commission, settlement statuses). Only a few are spelled out in the docs. | Phases 9–11 |
| **OPEN-4** | Export/import job polling contract — job id shape, status values, result/download URL, poll interval. | Phase 4 |
| **OPEN-5** | Presigned upload flow — when is `POST /presigned-upload` required vs. plain multipart? What does it return, and what does the client do with `upload_group_uuid`? | Phase 4 |
| **OPEN-6** | Is a shorter token TTL + refresh (or a cookie-based session) acceptable, given `localStorage` is XSS-exposed by construction? | Phase 3 |
| **OPEN-7** | Which ThemeForest license variant was purchased, and will this repo ever be public? Determines what may be committed. | Phase 0 |
| **OPEN-8** | Is there a realtime channel (WebSocket/Pusher/FCM web) for notifications, or is polling the only option? | Phase 4 |
| **OPEN-9** | Do tenant admins need a "view as vendor" or impersonation capability? No backend support exists today. | Phase 6 |
| **OPEN-10** | Dashboard widget contract — what does `GET .../dashboard-widgets` return, and is it configurable per actor? | Phase 13 |

### 14.3 Risks

| Risk | Impact | Mitigation |
|---|---|---|
| **Tenant leakage in the UI layer** — stale vendor data surviving a workspace switch | High (isolation defect visible to users) | Full state reset on switch (§5.3); workspace-keyed caches; explicit tests |
| **Scope** — ~50 modules × up to 3 surfaces | High | Strict phase order; one CRUD blueprint reused everywhere; generate feature scaffolds from a schematic |
| **Backend drift** — endpoints changing under the frontend | High | Contract test against `route:list`; regenerate Postman collections after backend changes; per-feature docs record the exact endpoints used |
| **Tagus↔Angular 22 port cost** — Angular 20 + zone.js + Karma source | Medium | Port design (SCSS/markup/patterns), rewrite behavior with signals; never copy demo data or client-side table logic |
| **Doc inconsistency in the backend repo** (OPEN-2) | Medium | Treat `Modules/*/routes/*.php` as the only ground truth; verify before each feature |
| **Bundle size** — Material + charts + editor | Medium | Lazy areas + lazy features; ApexCharts only; one editor; budget checks in CI |
| **Permission-key typos** — silent over- or under-exposure | Medium | Generate a `PermissionKeys` union type from the backend ACL configs; never inline string literals |
| **`localStorage` token + XSS** | Medium | Strict CSP, no `innerHTML` of server data, sanitize rich-text render, short TTL + refresh |
| **RTL/Arabic regressions** | Medium | RTL is a first-class QA lane, not a final pass; snapshot the shared kitchen-sink route in both directions |
| **Zoneless + third-party libs** (`ngx-scrollbar`, editors) that assume zone.js | Low–Medium | Validate each library in Phase 0; drop or wrap anything that misbehaves |

---

## 15. Definition of done (per feature)

A feature is complete when:

- [ ] Routes registered with `permission` + `breadcrumb` data and guarded
- [ ] Feature API service extends `CrudApiService` with typed model, filters, payload
- [ ] List screen: server-side pagination, sort, filter bar, empty/loading/error states
- [ ] Create/edit: reactive form, 422 mapping, unsaved-changes guard, translatable inputs where the backend is translatable
- [ ] Destructive actions behind `ConfirmDialog`
- [ ] Every action button gated by `*appHasPermission`
- [ ] Enums rendered via `status-chip`/`enumLabel` — no raw ints in templates
- [ ] Export/import wired where the backend offers it, with job polling
- [ ] Verified in light + dark + RTL, mobile + desktop
- [ ] Unit tests for the service; component tests for the list and form
- [ ] `documentation/features/<module>.md` written (endpoints, permissions, screens, enums)
- [ ] No `tenant_id` in any tenant/vendor request body; `X-Tenant-ID` only via the interceptor

---

## 16. Immediate next steps

1. Answer **OPEN-7** (license) and **OPEN-2** (authoritative route list — run
   `php artisan route:list --json` on a migrated backend and commit the output to this repo as
   `documentation/backend-routes.snapshot.json`).
2. Execute **Phase 0**. It is mechanical and unblocks everything.
3. File OPEN-1, OPEN-3, OPEN-4, OPEN-5, OPEN-8, OPEN-10 as backend questions/issues.
4. Build Phase 1 + 2, then use Phase 4's first CRUD screen (Admins) as the reference
   implementation every later feature is cloned from.
