# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The **Platform Admin dashboard** for a multitenant e-commerce marketplace. It is the client for
**one** backend guard: `admin-api` (`/api/admin/v1/**`). The tenant admin portal, vendor portal,
and customer storefront are separate applications and are **out of scope** — see
[Scope boundary](#scope-boundary).

**Current state:** an implemented Angular dashboard with shared UI, layout, and feature areas.
Inspect current source and `package.json` before assuming a component or capability is missing.

## API and UI references

- Use the matching CartJoin backend source to verify the admin route, controller,
  request, resource, filters, enums and ACL. The sibling `../CartJoin-Backend/`
  is the source checkout in this workspace. Use the project's in-repo
  `Laravel-Multitenancy-Ecommerce-Single-DB/` reference when available and
  confirm that it matches the backend version being integrated.
- Admin type generation still resolves the fixed in-repo path described under
  Generated code. Check that the matching checkout is present before running it.
- For UI work, reuse the Tagus port in `src/app/shared/`, `src/styles.scss`
  and `src/styles/_tokens.scss`. Consult the licensed local Tagus template
  when available. Keep the template source private.
- Start with `README.md` and the affected feature. If a legacy feature guide
  is absent, inspect its committed copy with
  `git show HEAD:admin-dashboard-frontend-documentation/features/<name>.md`
  where available. Verify any historic API details against the backend source.

## ⚠️ The backend docs are wrong on four points

Verified by reading source. **Follow this table, not `api-reference.md`.**

| #      | Docs claim                               | Reality                                                                                                                                                                                                                                  |
| ------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **C1** | Lists paginate as `data.items[]`         | **`data.data[]`** + `data.pagination{total, per_page, current_page, last_page, from, to}`. 197 of 204 collections use `data`; only 2 use `items` (`NotificationCollection`, Loyalty user transactions). `ApiClient` normalizes both.     |
| **C2** | `permission_type` is `'all' \| 'custom'` | **Int on read**: `1 = ALL`, `2 = CUSTOM`. The cast accepts a string on _write_ only.                                                                                                                                                     |
| **C3** | All enums int-backed from `1`            | **131 backed enums: 110 int, 21 string** (as of backend `ce6e521b`; `npm run gen:types` prints the live count). String-backed includes `OrderStatus`, both `PaymentStatus`es, all `Commission\*`, `Coupon\*`, `Payment\*`, `Settings\*`. |
| **C4** | Exports are always queued jobs           | **Two patterns** — async job (`202` + poll + download) for 6 resources; synchronous `GET /export` file stream for ~10 others. Reports use a third variant.                                                                               |

## Hard rules

1. **`tenant_id` IS legitimate on this surface.** The platform admin is central. It is a valid
   create-payload field (`POST /users`, `/faqs`, `/tenant-admins`, `/tenant-branches`,
   `/category/categories`, `/brands`, `/tenant-vendors`) and a valid `?tenantId=` list filter.
   _(The "never send `tenant_id`" rule belongs to the tenant and vendor surfaces — not this one.)_
2. **Never send `X-Tenant-ID`.** That header belongs to the vendor portal and guest storefront.
   There is no tenant-header interceptor in this app.
3. **404 means "not found."** The backend returns 404, never 403, for unknown or out-of-scope
   resources. Render a not-found state; never log out on a 404.
4. **403 is a permission error, not a session error.** Toast it; do not log out.
5. **Frontend permission checks are UX, not security.** The server re-checks every request via
   `permission:` middleware. A hidden button is not access control.
6. **Money (`DECIMAL(10,2)`) is a string end-to-end.** Never `parseFloat` for arithmetic.
7. **Never hand-write an enum value or permission key.** Import from `@domain/enums` and
   `@core/authorization/permission-keys`. Both are generated — see below.
8. **Never parse a permission key.** They are opaque strings. The shape is _not_ uniformly
   `resource.action`: `catalog.products.publish`, `payments.transactions.show`,
   `loyalty.programs.show-all`, `settings.platform.manage`, `user_groups.show` are all real.
9. **Components never call `HttpClient` directly.** Everything goes through a feature API service
   extending `CrudApiService<T>`, mirroring the backend's Controller → Service → Repository split.
10. **Never touch tokens or storage outside `core/auth/token.storage.ts`.**
11. Verify the admin API contract in the matching backend module before wiring
    a feature. Read the route file, controller, resource and form request.
12. Reuse the existing Tagus components and design tokens for layout, forms,
    dialogs, dark mode and RTL.
13. **Verify the route file before building a feature.** Resource shapes are irregular: Categories
    and Products sit under module prefixes (`/category/categories`, `/product/products`), Geo under
    `/area/*`; some resources use PATCH for `toggle-is-active` while Tenants/Vendors use PUT;
    oversight resources (Orders, Payments, Refunds, Returns, Shipments) are index + show only.

## Generated code

```bash
npm run gen:types          # regenerate
npm run gen:types:check    # CI drift gate
```

`scripts/generate-backend-types.mjs` reads **only** the in-repo
`Laravel-Multitenancy-Ecommerce-Single-DB/` checkout (no `--backend` override, no sibling
fallback) and emits:

- `src/app/domain/enums/*.ts` — generated enums preserving the PHP backing types.
  The current inventory is in `src/app/domain/enums/index.ts`.
- `src/app/core/authorization/permission-keys.ts` — the admin `PermissionKey` union
  and the generated catalogue count.

**These files are committed and must never be hand-edited.** Re-run after any backend change.

Two enum names collide across modules and are auto-prefixed: `PaymentStatus`
(→ `OrderPaymentStatus`, `PaymentPaymentStatus`) and `Gender` (→ `TenantAdminGender`,
`VendorAdminGender`). Labels are humanized fallbacks — the PHP `label()` methods return
translation keys, so real `en`/`ar` copy is owned by the frontend i18n service.

## Backend contract essentials

**Guard:** `admin-api`, JWT bearer, base `/api/admin/v1/`.

**Login** — `POST /auth/login { identity, password }` (identity is email _or_ username/phone) →
`{ admin, token, expires_in_minutes }`. Errors: `401` invalid credentials (also unknown identity —
deliberate anti-enumeration), `400` blocked, `403` inactive, `429` rate-limited, `422` validation.
Password reset uses **`code`**, not `otp`; change-password uses **`old_password`**.

**Permissions** arrive on `admin.role`:

```ts
{ permission_type: 1 | 2, permissions: PermissionKey[] | null }   // 1 = ALL grants everything
```

**Envelope:**

```jsonc
{ "success": true,  "statusCode": 200, "data": { … }, "message": "optional" }
{ "success": true,  "statusCode": 200, "data": { "data": [], "pagination": { … } } }
{ "success": false, "statusCode": 422, "message": "…", "errors": { "field": ["msg"] } }
```

**Async export/import** (Admins, Users, Tenants, Tenant Branches, Tenant Admins, Vendors):
`POST /export` → `202 { job_id }` → `GET /export/{job}/status` → `GET /export/{job}/download`.
Status is the enum **name string** (`QUEUED`/`PROCESSING`/`COMPLETED`/`FAILED`/`EXPIRED`), not an
int. Completed jobs **expire** — handle `EXPIRED` with a re-run action, not a dead download link.

**Synchronous export** (Geo, Audit Logs, Brands, Categories, Contact Messages, Coupons, FAQs,
Support Tickets, Taxes, Settings): `GET /export` streams the file. Some are throttled — surface
429 as a cooldown.

**Presigned upload:** `POST /presigned-upload` → `{ upload_url, s3_key, expires_at, … }`; `PUT` the
file to `upload_url`, then submit `s3_key`/`upload_group_uuid` with the entity payload. Limits:
10-minute URLs, 5 MB per file, 10 files per batch. Enforce client-side before requesting a URL.

**Other conventions:** translatable models take `{locale}.name`/`{locale}.description` for `en` and
`ar`; booleans are `0|1` tinyints; slugs are server-generated where `eloquent-sluggable` is used;
filters are camelCase query params (`?search=&isActive=&tenantId=&dateRange[from]=`).

**No realtime exists.** Pusher is installed and is the default broadcaster, but there are zero
`ShouldBroadcast` events. Notifications poll behind a `NotificationTransport` interface so a later
Pusher swap is one file.

## Scope boundary

| Surface             | Guard        | Status       |
| ------------------- | ------------ | ------------ |
| Platform Admin      | `admin-api`  | **This app** |
| Tenant Admin portal | `tenant-api` | Separate app |
| Vendor portal       | `vendor-api` | Separate app |
| Customer storefront | `user-api`   | Separate app |

Do not add multi-guard machinery (per-surface tokens, `X-Tenant-ID`, workspace switching) to this
application. If another surface is needed later it gets its own app or its own lazy area with its
own token.

Also excluded: the **inbound webhook receivers** (`POST /api/webhooks/payments/{provider}`,
`/api/webhooks/shipping-providers/{provider}`) that appear in the Postman collection — they are
server-to-server endpoints with HMAC signature auth, never called from a browser.

## Stack

- **Angular 22**, standalone components, **zoneless**, `bootstrapApplication()`
- `@angular/build:application` builder (not Webpack)
- **Vitest** (`@angular/build:unit-test`) — not Karma/Jasmine
- **npm** (`packageManager: npm@11.16.0`). The global preference is Bun; **defer to project config
  here** and use npm.
- Client-side Angular application; `angular.json` uses the application builder without SSR.
- SCSS and Angular Material/CDK are installed; preserve the existing Tagus port.

### Entry points

- `src/main.ts` — browser bootstrap
- `src/app/app.config.ts` — application providers
- `src/app/app.routes.ts` — application routes
- `src/styles.scss` — Tagus port and shared application styling

## Commands

```bash
ng serve
```

```bash
ng build
```

```bash
ng test
```

```bash
npm run gen:types
```

Single test file:

```bash
ng test --filter <test-file-pattern>
```

Do not run build or dev-server commands unless explicitly asked.

## State and data patterns

- **Signals** for component and shared state; **RxJS only at the HTTP boundary.** No NgRx.
- Reference data (geo, currencies, colors, tags, configs, `list-dropdown` calls) cached per
  session; entity lists never cached — refetch on navigation and after mutation.
- Lists are **server-side** paginated/sorted/filtered from `Paginated<T>`. Tagus's demo tables are
  client-side; do not copy that part.
- Cross-tenant list filters live in the **URL query**, not a store, so a filtered view is
  shareable and survives reload.

## Tagus template usage

The licensed local template, where available, includes source and a rendered demo.

Tagus is the **only** visual and UX source — layout, sidebar/header, cards, tables, forms, charts,
modals, theme customizer, dark mode, and RTL. Do not use any other admin template, design kit, or
invented chrome. It is **Angular 20 + zone.js + Material 20 + SCSS + Karma** — incompatible with
this project's stack; port the look, not the runtime.

Start with the closest component in the existing app. For template lookup, use these anchors:

| Need                                        | Where in the template (`/tagus/src/`)                                                     |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Global theme, dark mode, RTL                | `styles.scss` + partials `_sidebar.scss`, `_form.scss`, `_ui-kit.scss`, `_utilities.scss` |
| Shell: sidebar, header, footer, breadcrumbs | `app/common/`                                                                             |
| Theme customizer / dark-mode service        | `app/customizer-settings/`                                                                |
| Dashboards and card compositions            | `app/dashboard/`                                                                          |
| Data tables                                 | `app/tables/`                                                                             |
| Forms and inputs                            | `app/forms/`                                                                              |
| Buttons, dialogs, tabs, chips, and the rest | `app/ui-kit/`                                                                             |
| Charts                                      | `app/charts/`                                                                             |
| Login / forgot-password / reset screens     | `app/authentication/`                                                                     |
| Profile, settings, error and utility pages  | `app/pages/`                                                                              |

**Port the design, rewrite the behavior.** Copy SCSS tokens, markup structure, and component
patterns in as first-party code; re-implement stateful logic with signals. Rebuild the sidebar
data-driven from `NavItem[]` with permission filtering rather than hand-writing the template's
~900 lines of nav markup. Keep Tagus table/form _appearance_; keep our server-side paging and
API behavior.

**Forbidden for UI:** designing from scratch; a second palette/type scale/radius/shadow system;
stock Material look that is not how Tagus uses Material; copying another ThemeForest/admin kit.

**Licensing (ThemeForest Regular License):**

- ✅ Port markup/SCSS/patterns into this application as first-party code.
- ❌ Do **not** commit the `/tagus/` folder — it is
  git-ignored and must stay that way; do not publish the template source.
- ❌ Do not copy demo photography or demo content into production.
- ⚠️ Confirm the exact license variant before this repo is made public.

## Build order

Phase **0** setup → **1** core infra + codegen → **2** layout/design system → **3** auth →
**4** identity & tenancy _(establishes the CRUD blueprint every later feature clones)_ →
**5** marketplace → **6** reference data → **7** catalog → **8** commerce oversight →
**9** finance → **10** content & support → **11** ops → **12** analytics → **13** hardening.

**PREREQ-1 (backend, non-blocking):** `config/jwt.php` sets `ttl` to 30 days and `refresh_ttl` to
14 days — the refresh window expires _before_ the token. Recommend `JWT_TTL=60` and a
`refresh_ttl` larger than `ttl`. The frontend builds proactive refresh either way, but a 30-day
token in `localStorage` is a real exposure.

## Definition of done

Use guarded routes with `permission` + `breadcrumb` data; typed feature API
service **with path and verbs verified against the module's route file**; list screen with
server-side paging/filtering and empty/loading/error states; cross-tenant lists showing an owning-
tenant column; reactive form with 422 field mapping and unsaved-changes guard; destructive actions
behind a confirm dialog; every action gated by `*appHasPermission` with a **generated** key; enums
rendered from **generated** maps; export wired with the **correct mode** (async vs sync); UI
**built with the existing Tagus port**; verified in light + dark + RTL on mobile and desktop; unit tests for
the service and component tests for list and form; an update to an applicable feature guide;
no `X-Tenant-ID` anywhere.

## Relationship navigation (required for every implementation)

- Every record detail page uses the Tagus-derived horizontal `app-detail-tabs`, starting with
  **Overview**. Add a lazy table tab for each related implemented resource whose admin list
  supports a verified parent filter. Reuse the canonical list component and its server paging,
  filters, actions, loading/empty/error states, and exports. Complete ID sets embedded by a show
  resource may use `app-related-ids-table`; never simulate pagination of a partial API page.
- Verify the relationship in the backend model, controller whitelist, filter implementation,
  and resource before wiring a tab. Register reusable relationships in
  `src/app/features/relationships/related-detail-tabs.ts`. Record missing API support as an open question and wait for a verified parent filter.
- Parent scope is immutable: supply `RELATED_LIST_SCOPE` and pass it as `fixedFilters` to
  `ListPageController`. Apply it to every fetch/export, hide its filter controls, reset list query
  parameters when switching tabs, and recreate embedded content when the parent ID changes.
- Wherever a model reference is displayed (tables, mobile cards, details, summaries, chips,
  geography, or known audit actors), link its label to the implemented detail route by the actual
  model ID. Use `app-entity-link` or an explicit `DataTableColumn.reference`; central destinations
  live in `shared/utils/entity-destinations.ts`. Preserve readable text for missing/invalid IDs,
  unknown polymorphic actor types, unimplemented destinations, and denied show permissions.
- Keep links semantic and keyboard accessible, preserve bidi isolation, and never nest anchors or
  turn form selectors into navigation links. Gate each related tab and link on its destination's
  generated show permission. Cover lazy loading, fixed scope, URL changes, permissions, and links
  in tests; verify the shared Tagus light/dark and LTR/RTL treatment at mobile and desktop widths.

## UX polish and motion (required for current and future UI work)

Act as a senior UI/UX designer and frontend engineer when implementing or refining a feature.
Audit the existing screen and its shared components before changing it: hierarchy, spacing,
typography, action clarity, long content, mobile layout, and loading/empty/error/disabled states.
Implement focused improvements in the existing components and update their actual consumers.
Preserve public APIs, signals, reactive forms, data logic, permissions, paging, and URL state.

- Read the closest existing Tagus-derived component first. Reuse the established palette,
  type scale, spacing, radii, and semantic tokens in `src/styles/_tokens.scss`.
- Use gradients and shadows purposefully with existing theme tokens. Glass, glow, and other
  effects are candidates only when supported by Tagus and when readability benefits; do not
  add a competing visual system or decorate dense data/form surfaces indiscriminately.
- Use Angular-compatible CSS/SCSS and the shared `src/styles/_motion.scss`. Keep route entry
  brief, data rows/static cards stable, hover movement limited to actionable elements, and
  keyboard focus equally clear. Avoid `transition: all`, perpetual decorative motion, and
  animations that delay interaction. Keep Material/CDK tooltip, menu, and dialog behavior.
  Do not introduce Tailwind or React/Framer Motion for polish.
- Respect `prefers-reduced-motion`, including hover transforms and delays; maintain visible
  focus, touch usability, English/Arabic wrapping, RTL direction, and light/dark contrast.
- Run focused checks and verify desktop/mobile, light/dark, LTR/RTL, keyboard, touch, and
  reduced motion when a running application is available. Never run build or dev-server
  commands unless explicitly requested. Report unperformed visual checks honestly.
- Document the audit, chosen Tagus references, implemented changes, affected consumers,
  reusable code examples, checks actually run, and remaining limitations in the relevant
  feature guide. Use the checks above for the review.
