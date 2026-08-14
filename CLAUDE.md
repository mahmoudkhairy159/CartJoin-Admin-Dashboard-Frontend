# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The **Angular admin dashboard frontend** for a multitenant e-commerce marketplace. It is the
client for three of the backend's four JWT guards: **Platform Admin**, **Tenant Admin**, and
**Vendor Admin**. The customer/shopper surface (`user-api`) belongs to a separate storefront app
and is **out of scope** here.

**Current state: a bare `ng new` scaffold.** Nothing in `src/app/` beyond the generated shell has
been built. The full build is specified — read the plan before writing code.

## Read before writing any code

**`documentation/frontend-implementation-plan.md` is the master plan for this repository.**
It is the output of an inspection of the live backend, the Postman collections, and the Tagus
template, and it supersedes assumptions. Sections you will need most:

| Need | Section |
|---|---|
| Architecture decisions (D1–D10) and why | §1 |
| Folder structure and feature folder shape | §2 |
| What each role area contains | §3 |
| JWT guards, permissions, token/refresh, error policy | §4 |
| Tenant context, `X-Tenant-ID`, workspace switching | §5 |
| Response envelope, `CrudApiService`, backend conventions | §6 |
| Routes and guards | §7 |
| Tagus design system, tokens, component mapping, licensing | §8 |
| Feature-by-feature backend status table | §10 |
| Phase order (Phase 0 → 14) | §11 |
| Testing requirements | §12 |
| Docs to create | §13 |
| **Open questions that block work** | §14.2 |
| Per-feature definition of done | §15 |

Other docs listed in §13 (`architecture.md`, `api-integration.md`, `authentication.md`,
`multitenancy-frontend.md`, `design-system.md`, …) do not exist yet — create them as their
phases land, and do **not** create documentation files that were not requested or planned.

## External sources of truth

| Source | Location | Use for |
|---|---|---|
| Backend repo | `../Laravel-Multitenancy-Ecommerce-Single-DB/` | The API contract |
| Backend API reference | `../Laravel-Multitenancy-Ecommerce-Single-DB/documentation/api-reference.md` | Endpoint inventory per guard |
| Tenant isolation rules | `.../documentation/multitenancy.md` | The rules this frontend must mirror |
| Module status matrix | `.../documentation/README.md` | What is actually built |
| Postman collections | `.../documentation/postman/*.postman_collection.json` | Authoritative per-surface feature grouping |
| **Route files** | `.../Modules/<Name>/routes/{admin,tenant,vendor,user}-api.php` | **Ground truth** — beats every doc |
| Tagus template | `../themeforest-B5XFTUCx-tagus-material-design-angular-admin-dashboard-template/` | Visual/UX reference only (see licensing below) |

**Never invent backend behavior.** If an endpoint, field, status code, enum value, or permission
key is not in the route files or the docs above, it does not exist. Add it to §14.2 of the plan as
an open question instead of guessing.

> ⚠️ The backend's `api-reference.md` "Planned API surface" section contradicts its Postman
> collections for several modules (Coupon, CMS, Loyalty, Wallet, Reports, Dashboard, Pricing,
> SEO). Verify against `Modules/*/routes/*.php` or a `php artisan route:list` dump before
> building any of them. Tracked as OPEN-2.

## Hard rules

These are isolation and contract invariants, not style preferences. Violating them is a bug.

1. **`tenant_id` is never sent in a request body on the tenant or vendor surfaces.** The server
   derives it from the guard. On the **admin** surface it *is* legitimate — as a create-payload
   field and as a `?tenantId=` filter — because the platform admin is central.
2. **Only `core/interceptors/tenant-header.interceptor.ts` may set `X-Tenant-ID`.** It applies to
   the vendor surface only, and skips the globally-scoped vendor routes (`/auth`, geo, currency).
   A grep for the literal should return exactly one match.
3. **404 means "not found or not yours."** The backend returns 404 — never 403 — for cross-tenant,
   cross-vendor, unapproved-workspace, and unknown-tenant cases. Render a not-found state; never
   imply the record exists elsewhere, and never log the user out on a 404.
4. **403 is a permission error, not a session error.** Toast it; do not log out.
5. **Switching vendor workspace resets all feature state and caches.** Stale cross-workspace data
   on screen is a real isolation defect.
6. **Frontend permission checks are UX, not security.** The server re-checks every request. A
   hidden button is not access control.
7. **Money (`DECIMAL(10,2)`) is a string end-to-end.** Never `parseFloat` for arithmetic; format
   for display only.
8. **Enums are int-backed, starting at `1`; `0` is never a valid enum value.** Booleans are `0|1`
   tinyints in payloads. Never render raw ints — use the enum label/status-chip helpers.
9. **Components never call `HttpClient` directly.** Everything goes through a feature API service
   extending `CrudApiService<T>`, mirroring the backend's Controller → Service → Repository split.
10. **Never touch tokens or storage outside `core/auth/token.storage.ts`,** or the tenant id
    outside `core/tenant/tenant-context.service.ts`.

## Backend contract essentials

**Guards and base prefixes** (all JWT, `Authorization: Bearer <token>`):

| Area | Guard | Prefix | Tenant context |
|---|---|---|---|
| `/platform` | `admin-api` | `/api/admin/v1/` | Central; `tenantId` is a filter |
| `/tenant` | `tenant-api` | `/api/tenant/v1/` | Implicit from the admin's own record |
| `/vendor` | `vendor-api` | `/api/vendor/v1/` | Explicit `X-Tenant-ID` workspace |
| *(out of scope)* | `user-api` | `/api/user/v1/` | Storefront |

**Response envelope** (`ApiResponseTrait`):

```jsonc
{ "success": true,  "statusCode": 200, "data": {…}, "message": "optional" }
{ "success": true,  "statusCode": 200, "data": { "items": [], "pagination": { "total", "per_page", "current_page", "last_page" } } }
{ "success": false, "statusCode": 422, "message": "Validation failed", "errors": { "field": ["msg"] } }
```

**Login** — `POST /auth/login { identity, password }` (identity is email *or* username/phone),
returning `{ actor, token, expires_in_minutes }`. Error codes are normalized across all four
guards: `401` invalid credentials, `400` blocked, `403` inactive, `429` temporarily blocked,
`422` validation. Password reset uses **`code`**, not `otp`; change-password uses
**`old_password`**.

**Permissions** arrive on the actor's `role`: `{ permission_type: 'all' | 'custom', permissions: string[] }`.
Keys are `{resource-key}.{action}` — kebab-case resource, action in
`show | create | update | destroy | export` plus custom verbs (`refunds.settle`,
`payments.capture.confirm`). `permission_type: 'all'` grants everything.

**Other conventions:** translatable models take `{locale}.name` / `{locale}.description` for `en`
and `ar`; uploads are multipart (some flows use `POST /presigned-upload`); slugs are
server-generated where the backend uses `eloquent-sluggable`; filters are camelCase query params
(`?search=&isActive=&tenantId=&dateRange[from]=`); exports/imports are queued jobs that must be
polled, never awaited inline.

## Stack

- **Angular 22.1**, standalone components, **zoneless** (no `zone.js`), `bootstrapApplication()`
- `@angular/build:application` builder (not Webpack)
- **Vitest** (`@angular/build:unit-test`) — not Karma/Jasmine
- **npm** (`packageManager: npm@11.16.0`). The global preference is Bun; **defer to project
  config here** and use npm.
- SSR is currently configured (`@angular/ssr`, Express 5, `outputMode: "server"`).
  **Plan decision D2 removes it** in Phase 0 — every route is behind a browser-held JWT, so SSR
  adds no value and complicates auth/storage/tenant headers.
- Plan decision D3/D4 add **SCSS** and **Angular Material (M3 `mat.theme()`)** in Phase 0.
  Neither is installed yet.

### Entry points

- `src/main.ts` — browser bootstrap
- `src/app/app.config.ts` — application providers
- `src/main.server.ts`, `src/server.ts`, `src/app/app.config.server.ts`,
  `src/app/app.routes.server.ts` — SSR; **slated for deletion in Phase 0**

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
ng build --watch --configuration development
```

Single test file:

```bash
ng test --filter <test-file-pattern>
```

Component generation (standalone by default in Angular 22):

```bash
ng generate component features/tenant/products/pages/product-list
```

Do not run build or dev-server commands unless explicitly asked.

## State and data patterns

- **Signals** for component and shared state; **RxJS only at the HTTP/stream boundary.** No NgRx —
  this is CRUD-over-REST with per-screen state.
- Reference/lookup data (geo, currencies, colors, tags, configs, `list-dropdown` calls) is cached
  per session. **Vendor-area caches are keyed by workspace and cleared on switch.**
- Entity lists are never cached — refetch on navigation and after mutation.
- Lists are **server-side** paginated/sorted/filtered from `Paginated<T>`. Tagus's demo tables are
  client-side; do not copy that part.

## Tagus template usage

Tagus is the visual and UX reference for layout, sidebar/header behavior, cards, tables, forms,
charts, modals, the theme customizer, and RTL. It is **Angular 20 + zone.js + Material 20 + SCSS +
Karma** — not compatible with this project's stack.

**Port the design, rewrite the behavior.** Copy SCSS tokens, markup structure, and component
patterns into this app as first-party code; re-implement stateful logic with signals. Rebuild the
sidebar data-driven from a `NavItem[]` with permission filtering rather than hand-writing the
template's ~900 lines of nav markup.

**Licensing (ThemeForest Regular License):**
- ✅ Port markup/SCSS/patterns into this application as first-party code.
- ❌ Do **not** commit the unmodified `tagus/` folder here, and do not publish the template source.
- ❌ Do not copy demo photography or demo content into production.
- ⚠️ Confirm the exact license variant before this repo is made public (plan OPEN-7).

## Build order

Phases are dependency-ordered in plan §11: **0** setup → **1** core infra → **2** layout/design
system → **3** auth → **4** platform admin core (establishes the CRUD blueprint every later
feature clones) → **5** tenant core → **6** vendor portal ⛔ *blocked by OPEN-1* → **7** catalog →
**8** pricing → **9** commerce → **10** money → **11** fulfillment → **12** content →
**13** analytics/ops → **14** hardening.

**OPEN-1 blocks Phase 6:** there is no `vendor-api` endpoint listing a vendor admin's approved
tenant workspaces, and vendor login accepts only `{ identity, password }` despite the backend's
`ai-context.md` claiming a `tenant_id` is required. Resolve with the backend before building the
vendor workspace switcher.

## Definition of done

See plan §15. Summarized: guarded routes with `permission` + `breadcrumb` data; typed feature API
service; list screen with server-side paging/filtering and empty/loading/error states; reactive
form with 422 field mapping and an unsaved-changes guard; destructive actions behind a confirm
dialog; every action gated by `*appHasPermission`; enums rendered as chips/labels; export/import
wired with job polling where offered; verified in light + dark + RTL on mobile and desktop; unit
tests for the service and component tests for list and form; `documentation/features/<module>.md`
written; and no `tenant_id` in any tenant/vendor request body.
