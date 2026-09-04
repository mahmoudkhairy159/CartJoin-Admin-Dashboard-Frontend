# Implementation Prompt: Vendors and Vendor Admins

You are working in the Angular Platform Admin dashboard. Implement the **Vendors** feature pages to match the already implemented **Tenants** feature pages in design, layout, interaction style, routing quality, state handling, tests, and integration. Implement the **Vendor Admins** feature pages to match the already implemented **Tenant Admins** feature pages the same way.

The backend repository is already implemented and tested. You may edit or enhance the backend when a small endpoint/filter/response adjustment materially improves frontend UX or removes an unsafe workaround. If you touch backend code, keep it scoped, add/update backend tests, then regenerate frontend types when enums or ACL keys change.

## Read First

Read these frontend files before coding:

- `AGENTS.md`
- `CLAUDE.md`
- `admin-dashboard-frontend-documentation/frontend-implementation-plan.md`
- `admin-dashboard-frontend-documentation/features/tenants.md`
- `admin-dashboard-frontend-documentation/features/tenant-admins.md`
- `admin-dashboard-frontend-documentation/features/vendors.md`
- `admin-dashboard-frontend-documentation/features/vendor-admins.md`

Read these implemented frontend feature folders and copy their architecture/design patterns:

- `src/app/features/tenants/`
- `src/app/features/tenant-admins/`
- `src/app/domain/models/tenant.model.ts`
- `src/app/domain/models/tenant-admin.model.ts`
- `src/app/app.routes.ts`
- `src/app/layout/navigation/nav.config.ts`
- `public/i18n/en.json`
- `public/i18n/ar.json`

Verify the backend contract from source before writing services, models, forms, filters, or tests:

- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Vendor/routes/admin-api.php`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Vendor/App/Http/Controllers/Admin/**`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Vendor/App/Http/Requests/Admin/**`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Vendor/App/resources/Admin/**`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Vendor/config/acl.php`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/VendorAdmin/routes/admin-api.php`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/VendorAdmin/App/Http/Controllers/Admin/**`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/VendorAdmin/App/Http/Requests/Admin/**`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/VendorAdmin/App/resources/Admin/**`
- `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/VendorAdmin/config/acl.php`

Do not invent endpoints, payload fields, permissions, enum values, or visual design. If the actual backend differs from the feature docs, source wins.

## Goal

Ship two fully integrated feature groups:

1. **Vendors** at `/vendors`, designed like `/tenants`.
2. **Vendor Admins** at `/vendor-admins`, designed like `/tenant-admins`.

Both must be first-class Platform Admin screens: lazy routes, permission guards, nav entries, breadcrumbs, list/detail/form pages, URL-backed filters, server-side paging, empty/loading/error/not-found states, destructive confirmations, i18n in English and Arabic, RTL-safe layout, tests, and feature documentation updates.

## Vendors: Mirror Tenants

Create the Vendor feature folder and models using the Tenant feature as the blueprint:

- `src/app/features/vendors/vendors.routes.ts`
- `src/app/features/vendors/vendors.permissions.ts`
- `src/app/features/vendors/vendor-actions.ts`
- `src/app/features/vendors/services/vendors-api.service.ts`
- `src/app/features/vendors/models/vendor-filters.model.ts`
- `src/app/features/vendors/models/vendor-payload.model.ts`
- `src/app/features/vendors/pages/vendor-list/`
- `src/app/features/vendors/pages/vendor-form/`
- `src/app/features/vendors/pages/vendor-detail/`
- `src/app/domain/models/vendor.model.ts`

Design expectations:

- The list should visually match `TenantListComponent`: same Tagus card/table/filter/action patterns, same responsive table-card behavior, same toolbar rhythm.
- The form should visually match `TenantFormComponent`: translatable name/description tabs, identity/contact fields, active toggle/select, logo upload treatment, submit/cancel actions, 422 mapping, unsaved changes guard.
- The detail page should visually match `TenantDetailComponent`: identity header, summary cards, translation/detail blocks, action buttons, tabs/panels where useful.
- Use vendor-specific copy and fields, but do not introduce a new layout style.

Contract highlights to verify and implement:

- Vendor is global, not tenant-scoped: no `tenant_id`, no `tenantId`, no `X-Tenant-ID`.
- `GET /vendors` supports `search` and `isActive`; no server-side sorting unless source now says otherwise.
- `GET /vendors/list-dropdown` exists and is gated by `vendors.show`.
- `POST /vendors`, `PUT /vendors/{id}`, `DELETE /vendors/{id}`, `PUT /vendors/{id}/toggle-is-active`.
- `slug` is accepted on create and update.
- `phone` is optional; `email` is required.
- `is_active` is nullable/optional server-side. Choose a clear UI default, but do not lie about backend requirements.
- Logo upload max is 15,000 KB. For update with a logo, use multipart `POST` with `_method=PUT` if the backend still requires that Laravel file-upload workaround.
- Vendor export/import follows the actual backend source. If status/download routes exist, wire the async export component like Tenants. If they changed, follow source.
- Do not render unusable list columns such as `updated_at` if backend `indexSelected()` still omits them.
- Vendor detail should show read-only tenant/vendor relationship information only when the backend actually loads it. Link to separate features instead of editing unrelated subresources inline.

Integration expectations:

- Register `/vendors`, `/vendors/new`, `/vendors/:id`, `/vendors/:id/edit`.
- Add Marketplace nav entry with generated `vendors.*` permission keys.
- Add `VendorSelect` or a shared vendor picker only if needed by Vendor Admins; back it with `/vendors/list-dropdown`.
- Update i18n under `vendors`.
- Add service and component specs matching the coverage style of Tenants.

## Vendor Admins: Mirror Tenant Admins

Create the Vendor Admin feature folder and models using Tenant Admins as the blueprint:

- `src/app/features/vendor-admins/vendor-admins.routes.ts`
- `src/app/features/vendor-admins/vendor-admins.permissions.ts`
- `src/app/features/vendor-admins/vendor-admin-actions.ts`
- `src/app/features/vendor-admins/services/vendor-admins-api.service.ts`
- `src/app/features/vendor-admins/models/vendor-admin-filters.model.ts`
- `src/app/features/vendor-admins/models/vendor-admin-payload.model.ts`
- `src/app/features/vendor-admins/pages/vendor-admin-list/`
- `src/app/features/vendor-admins/pages/vendor-admin-form/`
- `src/app/features/vendor-admins/pages/vendor-admin-detail/`
- `src/app/domain/models/vendor-admin.model.ts`

Design expectations:

- The list should be the Vendor equivalent of `TenantAdminListComponent`: same filter-bar/table/menu patterns, same scoped-list behavior, same row action layout, same no-permission states.
- The form should be the Vendor equivalent of `TenantAdminFormComponent`: vendor picker replaces tenant picker; vendor role picker replaces tenant role picker; preserve password behavior, 422 mapping, nested address/profile UX when backend supports it, and unsaved changes guard.
- The detail should be the Vendor equivalent of `TenantAdminDetailComponent`: identity header, owning vendor, role, status, profile/address sections, lifecycle actions, not-found handling.
- Use Vendor Admin copy and data, but do not create a new design language.

Contract highlights to verify and implement:

- Vendor admin belongs to `vendor_id`, not `tenant_id`.
- No `X-Tenant-ID`.
- Use generated `vendor-admins.*` permission keys only.
- Routes include `GET /vendor-admins`, `GET /vendor-admins/vendor/{vendorId}`, `GET /vendor-admins/{id}`, `POST /vendor-admins`, `PUT /vendor-admins/{id}`, `DELETE /vendor-admins/{id}`, `PUT /vendor-admins/{id}/toggle-is-active`, `POST /vendor-admins/{id}/restore-account`, and the import/export routes that actually exist in source.
- `toggle-is-active` is a flip and must confirm, refetch, and avoid optimistic state changes.
- Delete is soft removal if backend still uses `deleted_by_user_at`.
- Restore may reactivate the account; verify source and reflect it in copy/tests.
- Create/update are JSON only if there is still no avatar/image field.
- `vendor_id` is required on create/update.
- `role_id` is nullable unless backend changed. The role picker must not be marked required if source says nullable.
- `VendorAdminGender` and `VendorAdminAddressType` must come from generated enums.
- List filters should round-trip through the URL: `search`, `vendorId`, `roleId`, `isActive`, `isOwner`, plus paging. Do not add unsupported filters.
- List rows should include an owning-vendor column on the cross-vendor list and omit it when scoped to one vendor, mirroring tenant-admins inside a tenant detail tab.
- Do not render timestamps from list payload if backend still omits them from `indexSelected()`.

Integration expectations:

- Register `/vendor-admins`, `/vendor-admins/new`, `/vendor-admins/:id`, `/vendor-admins/:id/edit`.
- Add Marketplace nav entry with generated `vendor-admins.*` permission keys.
- Add a vendor-scoped Vendor Admin tab/panel on Vendor detail if the Vendor detail design has tabs analogous to Tenant detail. It should mount the same canonical `VendorAdminListComponent` with a fixed `vendorId`, prefill create with `vendorId`, and preserve back-navigation context.
- Add i18n under `vendorAdmins`.
- Add service and component specs matching the coverage style of Tenant Admins.

## Backend Enhancements Allowed

You have permission to edit or enhance the backend to improve the frontend UX, but do it deliberately and test it.

Prioritize backend changes only when they avoid bad UX or heavy frontend workarounds, for example:

- Add missing `updated_at` selections when a resource advertises timestamps that the UI should show.
- Add vendor-scoped role picker/filter support, such as `vendorId` support on admin VendorRole list/all endpoints, if the current frontend would otherwise have to fetch all vendor roles and filter client-side.
- Add export status/download routes for Vendor Admins if the backend dispatches export jobs but exposes no way to retrieve them.
- Add import validation status routes only if import validation is asynchronous in source.
- Add a `list-dropdown` route only if the UI genuinely needs it and the backend module has the resource/service support.
- Prefer idempotent activate/deactivate endpoints over toggle-only endpoints only if the change can be done cleanly without breaking existing routes. Keep existing routes backward-compatible.

Backend-change rules:

- Keep route names, middleware, resources, and tests consistent with existing module conventions.
- Add or update feature tests in the Laravel module.
- If enums or ACL keys change, run `npm run gen:types` in the frontend and commit regenerated files.
- Update `admin-dashboard-frontend-documentation/features/vendors.md` and/or `admin-dashboard-frontend-documentation/features/vendor-admins.md` with the resolved contract.

## Shared Rules

- Use `CrudApiService<T>` or the existing feature service pattern. Components must not call `HttpClient` directly.
- Use generated permission keys and generated enums only. Never hand-write enum values or parse permission strings.
- Money values, if any appear through related resources, remain strings end-to-end.
- 403 is a permission error; toast/render permission state, never logout.
- 404 is not found; render not-found state, never logout.
- 422 maps to form controls using exact backend field names, including nested keys.
- Every action button is permission-gated with `*appHasPermission`.
- Every destructive or state-changing action confirms first and prevents duplicate submits.
- Preserve URL query params for list filters and scoped navigation.
- Keep Tagus-derived styles through existing shared components and local SCSS patterns from Tenants/Tenant Admins.
- Verify light, dark, RTL, mobile, and desktop behavior. Do not run a dev server unless explicitly asked by the user.

## Tests and Verification

Add tests at the same level as the implemented reference features:

- API service specs for exact paths, verbs, query serialization, body conversion, file upload edge cases, message-only success, export/import behavior, and error handling.
- Route specs for permissions and unsaved changes guards.
- List component specs for loading/error/empty/filtered-empty states, URL filters, permission-gated actions, scoped mode, row actions, and no unsupported columns.
- Form specs for create/edit payloads, field validation, backend 422 mapping, optional/required differences from Tenant/Tenant Admin, and unsaved changes.
- Detail specs for not-found, action gating, status actions, nested profile/address/relationship rendering, and scoped back-navigation.
- i18n keys present in both `public/i18n/en.json` and `public/i18n/ar.json`.

Run targeted tests for the changed frontend files. Run broader tests only when the touched surface is broad enough to justify it.

## Definition of Done

- Vendors and Vendor Admins are fully integrated in routes and navigation.
- Screens match the already implemented Tenants and Tenant Admins design patterns.
- Backend contract is verified from source and reflected in typed frontend services/models.
- Any backend enhancements are tested and documented.
- No unsupported endpoint, permission, enum, field, filter, or header is invented.
- No `X-Tenant-ID` is sent anywhere.
- Feature docs and i18n are updated.
- Relevant tests pass.
