# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The **Platform Admin dashboard** for a multitenant e-commerce marketplace. It is the client for
**one** backend guard: `admin-api` (`/api/admin/v1/**`). The tenant admin portal, vendor portal,
and customer storefront are separate applications and are **out of scope** — see
[Scope boundary](#scope-boundary).

**Current state:** an implemented Angular dashboard with shared UI, layout, and feature areas.
Inspect current source and `package.json` before assuming a component or capability is missing.

## Read before writing any code

**`admin-dashboard-frontend-documentation/frontend-implementation-plan.md` is the master plan.** It was written from an
inspection of backend _source_ (route files, resources, enums, casts, middleware, config) — not
from the backend's prose docs, which are wrong on several points.

| Need                                                 | Section |
| ---------------------------------------------------- | ------- |
| Verified contract corrections (C1–C4)                | §0      |
| Architecture decisions D1–D12                        | §1      |
| Folder structure                                     | §2      |
| Nav sections / dashboard structure                   | §3      |
| Auth, permissions, token lifecycle, error policy     | §4      |
| Cross-tenant data handling                           | §5      |
| Envelope, CRUD service, exports, uploads             | §6      |
| Routes and guards                                    | §7      |
| Tagus design system + licensing                      | §8      |
| Building blocks, notification transport, **codegen** | §9      |
| Feature breakdown — 58 folders, 377 endpoints        | §10     |
| Phases 0–13                                          | §11     |
| Testing requirements                                 | §12     |
| Docs to create                                       | §13     |
| Answers, assumptions, risks                          | §14     |
| Per-feature definition of done                       | §15     |

Consult the documentation index for existing guides; create remaining §13 docs as their phases land. Do **not** create
documentation files that were not requested or planned.

## External sources of truth

Both references live **inside this repository** (git-ignored, never committed). Read them
directly with the file tools. There is **no** sibling backend (`../Laravel-…`), no other clone,
and no guessing.

| Source                   | Location                                                                                            | Use for                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Backend (only)**       | `Laravel-Multitenancy-Ecommerce-Single-DB/`                                                         | **The only API contract — every endpoint, payload, and behavior**  |
| **Route files**          | `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/<Name>/routes/admin-api.php`                      | **Ground truth — beats every doc**                                 |
| Controllers / Resources  | `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/<Name>/App/Http/{Controllers,Resources}/**`       | Exact response shape and field names                               |
| Requests (validation)    | `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/<Name>/App/Http/Requests/**`                      | Payload keys, required fields, 422 field names                     |
| Admin Postman collection | `Laravel-Multitenancy-Ecommerce-Single-DB/documentation/postman/Admin APIs.postman_collection.json` | Feature grouping only (58 folders, 377 requests)                   |
| Enums                    | `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/*/App/Enums/*.php`                                | Codegen input — never transcribe by hand                           |
| ACL keys                 | `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/*/config/acl.php`                                 | Codegen input (223 keys)                                           |
| **Tagus template**       | `/tagus`                                                                                            | **The only design system** — layout, SCSS tokens, component markup |
| Tagus rendered demo      | `/tagus/documentation/`                                                                             | Built CSS/JS to inspect final visual output                        |

**These two directories are mandatory reading, not optional context.**

- **Before implementing any backend-facing behavior** — a service, a payload, a filter, an error
  case — open the relevant module under `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/` and
  read the route file, controller, resource, and form request. Do this _first_, every time.
- **Before implementing any UI** — a page, layout, card, table, form, dialog, or theme token —
  open the matching screen under `/tagus/src/` and port its structure and SCSS. Tagus is the
  **only** design source. Do not invent a look and do not copy another template.

**Never invent backend behavior.** If an endpoint, field, status code, enum value, or permission
key is not under `Laravel-Multitenancy-Ecommerce-Single-DB/`, it does not exist. Record it as an
open question in the plan's §14 rather than guessing. Do not consult another checkout.

**Never invent visual design.** If a screen or component exists in Tagus, port it. If there is no
exact equivalent, **compose from Tagus primitives** (cards, tables, forms, dialogs, chips, tabs,
charts, tokens). Do not design from scratch, do not introduce a second design language, and do
not fall back to stock Angular Material, Tailwind, or generic admin UI.

Neither directory is ever edited. They are read-only references and are listed in `.gitignore`
(the Tagus source must not be committed — see [licensing](#tagus-template-usage) — and the backend
is its own git repository).

## ⚠️ The backend docs are wrong on four points

Verified by reading source. **Follow this table, not `api-reference.md`.**

| #      | Docs claim                               | Reality                                                                                                                                                                                                                                  |
| ------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **C1** | Lists paginate as `data.items[]`         | **`data.data[]`** + `data.pagination{total, per_page, current_page, last_page, from, to}`. 197 of 204 collections use `data`; only 2 use `items` (`NotificationCollection`, Loyalty user transactions). `ApiClient` normalizes both.     |
| **C2** | `permission_type` is `'all' \| 'custom'` | **Int on read**: `1 = ALL`, `2 = CUSTOM`. The cast accepts a string on _write_ only.                                                                                                                                                     |
| **C3** | All enums int-backed from `1`            | **131 backed enums: 110 int, 21 string** (as of backend `ce6e521b`; `bun run gen:types` prints the live count). String-backed includes `OrderStatus`, both `PaymentStatus`es, all `Commission\*`, `Coupon\*`, `Payment\*`, `Settings\*`. |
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
11. **Read only `Laravel-Multitenancy-Ecommerce-Single-DB/` before you write the frontend.** Every
    feature starts in `Modules/<Name>/` there — route file, controller, resource, form request.
    Never write an API service from a doc, a memory, another clone, or an inference.
12. **Design only from Tagus.** Layout, spacing, colors, cards, tables, forms, dialogs, and
    dark/RTL behavior come **only** from `/tagus`. Find the closest template screen (or compose
    from Tagus primitives) and port it before writing markup or SCSS. No other visual source.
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

- `src/app/domain/enums/*.ts` — 129 enums, each with a const object, value union, label map, and
  type guard, preserving int vs string backing
- `src/app/core/authorization/permission-keys.ts` — the 223-key `PermissionKey` union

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

- **Angular 22.1**, standalone components, **zoneless**, `bootstrapApplication()`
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

**Location:** `/tagus` (source) and `/tagus/documentation/` (rendered demo build).

Tagus is the **only** visual and UX source — layout, sidebar/header, cards, tables, forms, charts,
modals, theme customizer, dark mode, and RTL. Do not use any other admin template, design kit, or
invented chrome. It is **Angular 20 + zone.js + Material 20 + SCSS + Karma** — incompatible with
this project's stack; port the look, not the runtime.

**Every UI task starts here.** Locate the closest screen or component under `/tagus/src/app/`
(and its SCSS), read it, then port it. If nothing matches 1:1, assemble the screen from Tagus
pieces listed below. Useful anchors:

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
- ⚠️ Confirm the exact license variant before this repo is made public (plan OPEN-7 — the one live
  open question).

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

See plan §15. Summarized: guarded routes with `permission` + `breadcrumb` data; typed feature API
service **with path and verbs verified against the module's route file**; list screen with
server-side paging/filtering and empty/loading/error states; cross-tenant lists showing an owning-
tenant column; reactive form with 422 field mapping and unsaved-changes guard; destructive actions
behind a confirm dialog; every action gated by `*appHasPermission` with a **generated** key; enums
rendered from **generated** maps; export wired with the **correct mode** (async vs sync); UI
**ported only from Tagus**; verified in light + dark + RTL on mobile and desktop; unit tests for
the service and component tests for list and form; `admin-dashboard-frontend-documentation/features/<name>.md` written;
no `X-Tenant-ID` anywhere.

## Relationship navigation (required for every implementation)

- Every record detail page uses the Tagus-derived horizontal `app-detail-tabs`, starting with
  **Overview**. Add a lazy table tab for each related implemented resource whose admin list
  supports a verified parent filter. Reuse the canonical list component and its server paging,
  filters, actions, loading/empty/error states, and exports. Complete ID sets embedded by a show
  resource may use `app-related-ids-table`; never simulate pagination of a partial API page.
- Verify the relationship in the in-repo backend model, controller whitelist, filter implementation,
  and resource before wiring a tab. Register reusable relationships in
  `src/app/features/relationships/related-detail-tabs.ts`. Missing API support is an explicit
  open question in the master plan, never an unfiltered table or a guessed endpoint.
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

- Read the closest Tagus markup/SCSS and existing app port first. Reuse the established palette,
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
  feature guide. Follow [UX polish and motion](admin-dashboard-frontend-documentation/features/ui-ux-polish.md).
