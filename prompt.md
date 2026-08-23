Implement the full `Users` platform-admin feature in this Angular frontend, end to end, by following the repository rules and verifying everything against the in-repo backend source before writing code.

Primary objective:
- Build the `Users` feature for the platform admin dashboard using the backend `admin-api` user endpoints.
- Match backend routes, payloads, validation, response shapes, permissions, export/import flow, and error handling exactly.
- Reuse existing shared components and the patterns already established in the repo, especially the `tenants` and `tenant-admins` features.
- Reuse Tagus template pages/components already present in this project as the only visual source, while improving polish, clarity, hierarchy, and responsiveness through better composition of existing design primitives instead of inventing a new design language.

Non-negotiable repo rules:
- Read `AGENTS.md`, `CLAUDE.md`, and `documentation/frontend-implementation-plan.md` before making changes.
- The only backend source of truth is `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/`.
- The only design source is `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/tagus/`.
- Do not invent endpoints, fields, validation, status codes, enum values, or permission keys.
- Do not invent a new UI style; compose from Tagus screens and existing app components.
- Components must not call `HttpClient` directly. Go through a feature API service extending the existing CRUD patterns in the repo.
- Never send `X-Tenant-ID`.
- Treat `tenant_id` and `tenantId` as legitimate for this platform-level feature where the backend requires/supports them.
- Use generated enums and permission keys only; never inline permission strings beyond the local feature permission map pattern already used in the app.

Backend files you must inspect first:
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/routes/admin-api.php`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/App/Http/Controllers/Admin/UserController.php`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/App/Http/Requests/Admin/User/StoreUserRequest.php`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/App/Http/Requests/Admin/User/UpdateUserRequest.php`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/App/Http/Requests/Admin/User/ImportUsersRequest.php`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/App/resources/Admin/User/`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/App/Filters/UserFilter.php`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Laravel-Multitenancy-Ecommerce-Single-DB/Modules/User/config/acl.php`

Helpful existing frontend references to mirror:
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/src/app/features/tenant-admins/`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/src/app/features/tenants/`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/src/app/features/admins/`
- `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/documentation/features/users.md`

Tagus references:
- Start from the closest table, form, profile/detail, chips, cards, dialogs, and responsive layout examples under:
  - `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/tagus/src/app/tables/`
  - `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/tagus/src/app/forms/`
  - `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/tagus/src/app/pages/`
  - `C:/Users/mahmo/OneDrive - Wardlin/Desktop/My Projects/4-Personal Projects/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/tagus/src/app/ui-kit/`
- Reuse Tagus spacing, card structure, section rhythm, filters layout, form grouping, states, dark mode, and RTL behavior.

Feature scope to implement:
1. Routing
- Add lazy-loaded `users` routes consistent with the existing feature route structure.
- Provide list, create, detail, and edit routes.
- Add route permission metadata and breadcrumbs in the same style as existing features.

2. Permissions
- Create a `users.permissions.ts` map consistent with other feature permission files.
- Use generated permission keys from `@core/authorization/permission-keys`.
- Gate list, create, edit, delete, export, import, toggle-active, and restore-account UI actions correctly.

3. API layer
- Create a dedicated `users-api.service.ts` and tests.
- Match the backend route contract exactly for:
  - `GET /users`
  - `GET /users/list-dropdown`
  - `GET /users/tenant/{tenantId}`
  - `GET /users/{id}`
  - `POST /users`
  - `PUT /users/{id}`
  - `DELETE /users/{id}`
  - `POST /users/{id}/toggle-is-active`
  - `POST /users/{id}/restore-account`
  - `POST /users/export`
  - `GET /users/export/{job}/status`
  - `GET /users/export/{job}/download`
  - `POST /users/import`
  - `POST /users/import/validate`
  - `GET /users/import/validate/{job}/status`
- Follow the same export/import job handling patterns already used by comparable async-export features.

4. Models and payloads
- Add the domain-facing models and feature payload/query models needed for the list, detail, create/update, dropdown, and async job flows.
- Keep the shapes aligned with the backend resource and request files.
- Preserve exact field names from the backend.

5. Validation and form behavior
- Implement client-side validation that mirrors backend rules where appropriate, without diverging from the backend contract.
- Backend request validation remains the authority; map server-side `422` errors correctly to fields and summary UI.
- Pay close attention to:
  - required `tenant_id`
  - per-tenant uniqueness semantics
  - `is_active` and `blocked` as numeric 0/1 semantics, not ad-hoc booleans in the request payload
  - image file constraints
  - password and password confirmation rules
  - update differences versus create
  - any backend quirks such as fields accepted on create but ignored or handled differently on update
- If multipart is required for image uploads, preserve the existing repo patterns for JSON vs `FormData` submission and `_method=PUT` spoofing when needed.

6. Screens
- Build:
  - user list page
  - user create/edit form page
  - user detail page
- The list page should support the backend-supported filters only, server-side pagination, server-side sorting where truly supported, loading/empty/error states, and a tenant column/filter where appropriate.
- The form should clearly group identity, account, tenant, security, and media/avatar fields using reusable shared form components and existing layout patterns.
- The detail page should present identity, status, tenant, audit-ish metadata, and account-related information in a clean Tagus-style composition using cards/sections/chips already used elsewhere in the app.

7. Design and UX expectations
- Reuse existing app shared components first, then extend them only when there is a clear gap.
- Use `tenant-admins` and `tenants` as the main implementation references for page composition, state handling, filters, page header actions, detail summaries, and form structure.
- Use `admins` as a reference for account-management interactions where it fits.
- Keep the interface visually stronger and more polished by improving hierarchy, spacing, alignment, empty states, action grouping, and responsive behavior, but do this through existing Tagus/app primitives only.
- Avoid generic or flat CRUD layouts. Prefer a composed, production-quality admin experience grounded in the design system already present in the repo.

8. Reuse targets
- Reuse existing shared blocks such as page headers, data table patterns, filters, chips, dialogs, empty/error states, entity selectors, tenant selectors, export/import controls, and permission directives whenever available.
- Prefer adapting existing components over creating brand new ones.
- If a new shared helper/component is necessary, make it generally reusable and consistent with the existing architecture.

9. Error handling and state handling
- Respect repo rules:
  - `404` means not found, never logout
  - `403` means permission denied, never logout
  - only `401` should participate in auth refresh/session handling
- Provide robust loading, retry, empty, filtered-empty, validation-error, and destructive-action confirmation states.
- Ensure export/import async states are clear and resilient.

10. Tests
- Add or update unit/component/spec coverage in the same style as the surrounding features.
- Cover API contract behavior, payload shaping, screen states, permission gating, validation mapping, and critical interaction flows.

11. Documentation
- Update or create the feature documentation needed by repo convention for `users`.
- If you discover a backend ambiguity, contradiction, or missing behavior, record it in the appropriate project documentation instead of guessing.

Implementation notes:
- Treat `documentation/features/users.md` as a strong reference, but backend source files still win if anything differs.
- Follow the current project architecture, naming, standalone-component patterns, signal usage, route organization, test style, and SCSS conventions already present in implemented features.
- Preserve consistency with existing list/detail/form pages so the new feature feels native to this app.
- Do not run build or dev-server commands unless explicitly requested, but do run targeted tests relevant to the feature when appropriate.

Definition of success:
- The `Users` feature is fully implemented and integrated into the app.
- It matches the backend contract exactly.
- It handles validation and edge cases cleanly.
- It feels visually consistent with Tagus and the rest of the app.
- It reuses and elevates existing patterns from `tenants`, `tenant-admins`, and related pages rather than duplicating or inventing new systems.
