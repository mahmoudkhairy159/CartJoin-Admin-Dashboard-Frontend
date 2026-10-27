# AGENTS.md

This file orients any AI coding agent working in this repository. It is the single entry point —
read it first. **`CLAUDE.md` is the full guide; this file is its non-negotiable core.** Keep the
two in sync when either changes.

## What this project is

The **Platform Admin dashboard** for a multitenant e-commerce marketplace — an Angular 22
(standalone, zoneless, Vitest) client for exactly one backend guard: `admin-api`
(`/api/admin/v1/**`). The tenant portal, vendor portal, and customer storefront are separate
applications and out of scope.

## The two references you must always use

Both live **inside this repository**, are **git-ignored**, and are **read-only**. Never edit them,
never commit them.

| Reference             | Path                                        | Role                                                                                                                                            |
| --------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend (Laravel)** | `Laravel-Multitenancy-Ecommerce-Single-DB/` | **The only API contract.** Every endpoint, payload, field name, status code, enum, and permission key. No other clone, sibling path, or memory. |
| **Tagus template**    | `/tagus`                                    | **The only design system.** Layout, SCSS tokens, cards, tables, forms, dialogs, dark mode, RTL. Nothing else.                                   |

### Rule 1 — The only backend is `Laravel-Multitenancy-Ecommerce-Single-DB/`

That in-repo checkout (git-ignored, read-only) is the **sole** API source of truth. Do not read a
sibling clone (`../Laravel-Multitenancy-Ecommerce-Single-DB`), do not follow `--backend` /
`BACKEND_REPO_PATH` to some other tree, and do not invent endpoints from memory or from this
frontend's prose.

Before you write a service, a model, a payload, a filter, or an error path, open the module:

```
Laravel-Multitenancy-Ecommerce-Single-DB/Modules/<Name>/
  routes/admin-api.php                 # ground truth: paths + verbs. Beats every doc.
  App/Http/Controllers/Admin/**        # behavior, status codes
  App/Http/Resources/**                # exact response shape and field names
  App/Http/Requests/**                 # payload keys, required fields, 422 field names
  App/Enums/*.php                      # enum backing (int vs string) — codegen input
  config/acl.php                       # permission keys — codegen input
```

Also available inside **that same folder**:
`Laravel-Multitenancy-Ecommerce-Single-DB/documentation/postman/Admin APIs.postman_collection.json`
(58 folders, 377 requests) for feature grouping — grouping only, not the contract.

**Never invent backend behavior.** If it is not in a route file or controller under
`Laravel-Multitenancy-Ecommerce-Single-DB/`, it does not exist — record it as an open question in
`admin-dashboard-frontend-documentation/frontend-implementation-plan.md` §14 instead of guessing. That checkout's prose
docs are wrong on four verified points (C1–C4 in `CLAUDE.md`); trust its source files over its
docs.

### Rule 2 — Design comes only from Tagus

Tagus is the **sole** visual and UX source. Do not invent a look, do not pull from other admin
templates, Material defaults, Tailwind, or generic “dashboard” aesthetics. If it is not in Tagus,
it is not the design.

Before you write markup or SCSS:

1. Open `/tagus/src/` and find the closest screen (or compose from the closest Tagus primitives:
   card, table, form, dialog, chip, tab, chart).
2. Port its structure, spacing, tokens, and SCSS.
3. Rewrite only the behavior (signals, API, permissions). Demo tables in Tagus are client-side —
   keep **server-side** paging from our API; keep the Tagus look.

| Need                                    | Where (`/tagus/src/`)                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| Theme, dark mode, RTL                   | `styles.scss`, `_sidebar.scss`, `_form.scss`, `_ui-kit.scss`, `_utilities.scss` |
| Sidebar / header / footer / breadcrumbs | `app/common/`                                                                   |
| Theme customizer, dark-mode service     | `app/customizer-settings/`                                                      |
| Dashboard cards and compositions        | `app/dashboard/`                                                                |
| Data tables                             | `app/tables/`                                                                   |
| Forms and inputs                        | `app/forms/`                                                                    |
| Buttons, dialogs, tabs, chips, etc.     | `app/ui-kit/`                                                                   |
| Charts                                  | `app/charts/`                                                                   |
| Login, forgot/reset password            | `app/authentication/`                                                           |
| Profile, settings, error pages          | `app/pages/`                                                                    |

**Port the design, rewrite the behavior.** Tagus is Angular 20 + zone.js + Karma — incompatible
with this stack. Copy tokens, markup structure, and patterns as first-party code; re-implement
state with signals. Build the sidebar data-driven from `NavItem[]` with permission filtering, not
from the template's ~900 lines of hand-written nav markup.

**No equivalent screen is not a license to invent.** Combine existing Tagus layouts and components
until the feature fits. Do not introduce new palettes, type scales, radii, shadows, or layout
conventions.

**Licensing (ThemeForest Regular License):** porting markup/SCSS into this app is fine; committing
or publishing the template source is not, and neither is shipping its demo photography or copy.

## Before touching code

Read **`admin-dashboard-frontend-documentation/frontend-implementation-plan.md`** — the master plan (contract corrections
§0, architecture decisions §1, folder structure §2, auth §4, CRUD/exports/uploads §6, routes §7,
feature breakdown §10, phases §11, definition of done §15).

Then read **`CLAUDE.md`** for the full hard-rules list, the backend contract essentials (envelope,
pagination, permissions, export modes, presigned uploads), and the stack details.

## Hard rules (abbreviated — full list in `CLAUDE.md`)

1. **`tenant_id` IS legitimate here.** The platform admin is central; it is a valid create-payload
   field and a valid `?tenantId=` filter.
2. **Never send `X-Tenant-ID`.** That header belongs to other surfaces.
3. **404 means "not found."** Render a not-found state; never log out on 404.
4. **403 is a permission error, not a session error.** Toast it; do not log out.
5. **Frontend permission checks are UX, not security.**
6. **Money (`DECIMAL(10,2)`) is a string end-to-end.** Never `parseFloat` for arithmetic.
7. **Never hand-write an enum value or permission key.** Import from `@domain/enums` and
   `@core/authorization/permission-keys` — both generated, committed, never hand-edited.
8. **Never parse a permission key.** They are opaque strings.
9. **Components never call `HttpClient` directly.** Go through a feature API service extending
   `CrudApiService<T>`.
10. **Never touch tokens or storage outside `core/auth/token.storage.ts`.**
11. **Read only `Laravel-Multitenancy-Ecommerce-Single-DB/` before writing the frontend feature.** (Rule 1 above.)
12. **Design only from Tagus.** (Rule 2 above.) No other visual source.
13. **Verify the route file** — resource shapes are irregular (module prefixes like
    `/category/categories`, `/product/products`, `/area/*`; PATCH vs PUT toggles; oversight
    resources are index + show only).

## Generated code

```bash
npm run gen:types
```

```bash
npm run gen:types:check
```

`scripts/generate-backend-types.mjs` reads **only**
`Laravel-Multitenancy-Ecommerce-Single-DB/` and emits `src/app/domain/enums/*.ts` (129 enums) and
`src/app/core/authorization/permission-keys.ts` (223 keys). **Committed; never hand-edit.** Re-run
after any change in that checkout. If the folder is missing, clone/copy the backend there — do
not point codegen at another path.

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

Package manager is **npm** (`packageManager: npm@11.16.0`) — defer to project config over any
global Bun preference. Do not run build or dev-server commands unless explicitly asked.

## Definition of done

See `admin-dashboard-frontend-documentation/frontend-implementation-plan.md` §15 and the summary in `CLAUDE.md`. Every
feature needs: paths and verbs **verified against the module's route file**; a UI **ported only
from Tagus** (no invented chrome); server-side paging/filtering with empty/loading/error states;
422 field mapping; actions gated by `*appHasPermission` with generated keys; enums from generated
maps; the correct export
mode (async vs sync); verified in light + dark + RTL on mobile and desktop; unit and component
tests; `admin-dashboard-frontend-documentation/features/<name>.md`; and no `X-Tenant-ID` anywhere.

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
