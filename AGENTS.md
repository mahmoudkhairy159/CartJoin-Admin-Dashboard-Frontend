# AGENTS.md

This file orients any AI coding agent working in this repository. It is the single entry point —
read it first. **`CLAUDE.md` is the full guide; this file is its non-negotiable core.** Keep the
two in sync when either changes.

## What this project is

The **Platform Admin dashboard** for a multitenant e-commerce marketplace — an Angular 22
(standalone, zoneless, Vitest) client for exactly one backend guard: `admin-api`
(`/api/admin/v1/**`). The tenant portal, vendor portal, and customer storefront are separate
applications and out of scope.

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
11. Verify the admin API contract in the matching backend module before wiring a feature.
12. Reuse the existing Tagus components and design tokens.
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
`Laravel-Multitenancy-Ecommerce-Single-DB/` and emits `src/app/domain/enums/*.ts` and
`src/app/core/authorization/permission-keys.ts`. Check the enum index and permission catalogue
for the current inventory. **Committed. Never hand-edit.** Re-run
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

See `CLAUDE.md` for the full checklist. Every
feature needs: paths and verbs **verified against the module's route file**; a UI **built with the existing
Tagus port** (no invented chrome); server-side paging/filtering with empty/loading/error states;
422 field mapping; actions gated by `*appHasPermission` with generated keys; enums from generated
maps; the correct export
mode (async vs sync); verified in light + dark + RTL on mobile and desktop; unit and component
tests; an update to an applicable feature guide; and no `X-Tenant-ID` anywhere.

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
