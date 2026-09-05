# Findings & Decisions: 005 Tenant Administration

## Core admin API integration (2026-08-30)

- The frontend-relative backend path `Laravel-Multitenancy-Ecommerce-Single-DB/` is absent in this checkout, but the same required backend source is available as the sibling workspace root `C:\Users\mahmo\OneDrive - Wardlin\Desktop\My Projects\4-Personal Projects\Laravel-Multitenancy-Ecommerce-Single-DB`. Contract reads for Phase 19 use that source tree only.
- The Core feature documentation exists at `admin-dashboard-frontend-documentation/features/core-config.md` and defines configs as a singleton sparse-patch settings document, tags as flat CRUD, and colors as translatable swatch CRUD.
- Verified routes: configs expose `GET /configs`, `PUT /configs`, `GET /configs/tenant-terms`, and `GET /configs/client-terms`; tags expose list, dropdown, show, create, update, destroy under `/tags`; colors expose the same under `/colors`.
- Verified ACL keys are exactly `configs.show`, `configs.update`, `tags.show`, `tags.create`, `tags.update`, `tags.destroy`, `colors.show`, `colors.create`, `colors.update`, and `colors.destroy`.
- `core_config.php` currently contains seven config sections and 43 registered keys. The form must remain registry-driven rather than key-hardcoded.
- Final local validation passed app TypeScript, spec TypeScript, focused Core Vitest, locale key parity, and `git diff --check` with line-ending warnings only.
- `npm run gen:types:check` could not be treated as a valid Phase 19 gate in this environment: the required frontend-relative backend checkout was initially absent, and copying the sibling backend into that ignored path exposed generated-file drift against the existing committed frontend types. The generated files were restored to their pre-task committed state.
- Live API smoke remains unverified because localhost ports were not serving the backend and the configured development host did not resolve from this environment.
- Follow-up Core audit on 2026-08-30 confirmed the implemented request/response bindings against the current source tree: tag filters/payload/resource match `search`, `isActive`, `name`, `is_active`; color filters/payload/resource match `title`, `code`, localized `{locale}.title`, and `{ id, code, title, translations }`; config updates remain sparse registry-key payloads. The current backend has `ColorRepository::applyDefaultSorting()` sorting colors by primary key, so the frontend's no-color-sort behavior fits the source.
- Full Vitest is still blocked by unrelated existing failures outside Core: `geo.country.form.placeholders.timezone` is untranslated in Arabic, and the geo country list spec expects no `timezone` column while the component includes one. Several unrelated suites also attempt real network dropdown calls and fail DNS in this environment.

## Tenant-branch full address contract (2026-08-22)

- The target removes the obsolete branch-address `label` across reads and writes and expands store/update to accept type, phone, geography ids, postal code, latitude/longitude, and per-locale translated address text.
- Existing tenant-branch model/detail and locale files are already staged or mixed; implementation must preserve their prior geography-name/detail work and layer only the new contract changes.
- The current ignored backend mirror still shows the older `label` schema across migrations/model/filter/resource/import/export/seeder and older request behavior, despite the user's precise newer-contract description. Treat this as mirror drift: implement the explicitly supplied contract in the frontend and do not edit the read-only backend reference.
- Current frontend stale assumptions include translated `label` controls/payloads, detail rendering, fixtures, and documentation that calls type/phone/geography/postal fields read-only or unvalidated.
- The current branch form edits locale name/address plus a coordinate pair and branch-level phone/email. It has no writable address type, address phone, postal code, or geo ids; these need distinct controls so branch contact phone remains separate from `address.phone`.
- The existing shared `app-geo-cascade` already handles correlated country/state/city ids and was recently integrated into tenant-admin forms; it is the correct Tagus-derived reusable control for branch geography rather than another lookup implementation.
- `location` can remain the form's coordinate pair and mapper source for `address.latitude`/`longitude`; the expanded nested address fields should be added alongside it without changing the map interaction.
- The cleanest 422-compatible form topology is to keep branch translations at root (`en.name`, `ar.name`) and introduce a real nested `address` form group containing locale address text, type, phone, postal code, geo ids, and the location pair. A second `app-translatable-input` can bind directly to that group.
- With the nested form topology, backend errors for `address.en.address`, `address.type`, `address.phone`, `address.country_id`, `address.state_id`, `address.city_id`, and `address.postal_code` map automatically through `form.get()`. Coordinate errors still need aliases from `address.latitude`/`address.longitude` to `address.location`.
- Tagus's basic-form pattern already covers fill-appearance selects, phone/postal inputs, and responsive 6/4-column address grids. The existing shared geo cascade supplies the three-level selector inside that pattern; no new SCSS design system is needed.
- The obsolete address-label chip has dedicated branch-detail SCSS and can be removed entirely. Detail address translations reduce to `{ address }`, while address metadata remains ordinary info-card rows.
- The target read model should include `type_label` and nested `country`/`state`/`city` objects rather than the mirror's temporary flat `*_name` fields; detail geography should derive names from those nested objects.

## Tenant-admin address label removal (2026-08-22)

- The worktree already contains uncommitted changes in the tenant-admin model, form payload mapper, form component/template/spec, and detail component/template/spec; edits must be surgical and preserve all other changes.
- Repository rules require the in-repo `Modules/TenantAdmin` route/controller/resource/request sources to define the contract and Tagus to define form/detail presentation.
- A removed backend address field must disappear from the TypeScript read/write model, reactive form controls, payload serialization, rendered detail fields, localized validation labels/messages where feature-specific, and all tenant-admin fixtures/assertions that still encode it.
- The verified route and controller remain the same CRUD contract (`POST /tenant-admins`, `PUT /tenant-admins/{id}`, `GET /tenant-admins/{id}`), with `showWith()` eager-loading the single address and its geography relations.
- The current in-repo backend mirror still contains `address.label` in both platform-admin form requests and both admin address resources, and the model/migration still contain `label`. This conflicts with the user's stated newer backend contract; frontend work will follow the explicit requested removal while recording the mirror drift rather than changing the read-only backend.
- The backend mirror is itself heavily modified and includes untracked TenantAdmin base resources, so Git baseline diffs are not a reliable substitute for reading the current source files directly.
- Frontend contract assumptions are localized: `TenantAdminAddress.label`; `TenantAdminAddressFormValue.label`; payload serialization; the address form control/template/error lookup; edit-form patching; the address detail row; two bilingual tenant-admin keys; tenant-admin form/detail fixtures; and the tenant-admin feature document.
- Existing overlapping edits add geography ids/names and a Tagus-compatible shared geo cascade. Removing `label` does not require altering those changes or changing layout SCSS; the remaining address fields naturally reflow in the existing responsive two-column grid.
- Tagus's matching basic-form primitive uses responsive Bootstrap-style columns containing `.tagus-form-group` and fill-appearance Material fields; its profile detail primitive uses labelled value rows. Deleting one field from the existing grid/list preserves the mandated Tagus structure without introducing any new visual treatment.
- The form spec currently uses `address.label` only to trigger the conditional street-address requirement and in fixtures. That validation can be tested through another still-supported optional field (address phone), while the payload assertion should explicitly verify `label` is absent.
- The detail spec does not need a replacement field assertion beyond its existing address/geography coverage; removing `label` from its typed fixtures makes contract drift a compile-time failure.
- Final source and locale audits are clean. The tenant-admin frontend neither reads, renders, validates, nor serializes address `label`; other features' legitimate `label` fields and translations were left untouched.
- Final focused validation passed 38 TenantAdmin tests plus both application/spec TypeScript checks. The only unresolved external consistency note is the stale in-repo backend mirror, which still advertises `address.label` despite the user's stated backend removal.

## Shared date/time fields and trading-hours UX (2026-08-22)

- The request requires two real shared callers (`app-date-field`, `app-time-field`); a date-time wrapper must not be created unless inspection finds an actual caller.
- Wire values must remain strings: birth dates `YYYY-MM-DD`, working-hour slot times `HH:mm`.
- The existing dirty worktree, including working-hours changes from Phase 15, is user-owned baseline and must be preserved.
- Exact required gates: application TypeScript, spec TypeScript, full Angular Vitest, and generated-type drift. Build and dev-server commands are forbidden.
- The master plan confirms standalone zoneless Angular, signals for component state, runtime en/ar RTL switching, Material M3 themed from Tagus, dumb shared UI wrappers, and reactive-form 422 error mapping. No new API behavior is required for this task.
- Existing reusable form controls use `ControlValueAccessor`, signal-held internal state, `OnPush`, Tagus's `.tagus-form-group.without-icon`, caller-supplied translated label/hint inputs, automatic parent-control error discovery where possible, and stable generated ids. The date/time wrappers should follow that CVA shape.
- Current dependencies contain `date-fns@4.4.0`, not the prompt's stated `luxon@4.4.0`; neither is used in `src/`. Native Material adapter support is already shipped by `@angular/material`, so no adapter dependency is presently justified.
- `APP_LOCALE_ID` resolves persisted `en` to `en-US` and `ar` to `ar` at bootstrap; `I18nService` also publishes a language signal, sets document/overlay direction, and reloads on a real language change. Shared pickers can call the singleton `DateAdapter.setLocale` from that signal for calendar/time overlay locale.
- The existing editor already preserves seven-day enum order, clears closed-day slots, normalizes seconds to `HH:mm`, and enforces required/start-before-end/no-overlap only on the client. Its present day error is one coarse value copied to every slot, its open-day default is empty, and tests still query `input[type="time"]`.
- Backend evidence: Admin store/update and TenantAdmin store/update accept nullable `birth_date` with `date` + `before:today`; profile's `AuthUpdateAdminRequest` accepts nullable `date`; platform working hours require `working_days.*.slots.*.{from,to}` in exact `date_format:H:i`.
- Tagus's closest primitives are fill-appearance `mat-form-field` datepickers with suffix toggles, expansion-panel header summaries, action rows, stroked `tagus` buttons, and warn/destructive buttons. Tagus has no timepicker screen, so the same form primitive must frame Material 22's timepicker.
- Material 22.1.2's native adapter uses `Intl.DateTimeFormat(this.locale, ...)` for calendar/date/time option display, exposes `setLocale`, parses `HH:mm`/AM-PM time strings, and supports time comparison. `MAT_DATE_LOCALE` defaults to Angular `LOCALE_ID`, so it aligns with the app's persisted `en-US`/`ar` bootstrap locale without an extra dependency.
- Picker implementation decision: native adapter with custom `MatDateFormats` that keep locale-aware dates but force Material time inputs/options to the required 24-hour `h23` presentation. External CVA values stay strings; strict converters produce local-calendar `YYYY-MM-DD` and `HH:mm` without timezone arithmetic.
- The global Tagus port already styles datepicker overlays for light/dark and reverses calendar navigation under `.rtl-enabled`; Material 22 timepicker overlays inherit CDK direction but need the analogous Tagus background/shape/elevation variables added to `_ui-kit.scss`.

## Tenant hours/owners read-path correction (2026-08-22)

- The user reports that the in-repo backend mirror now eager-loads `workingHours.slots` and `owners` for tenant show. This must be verified from source before model or component changes.
- Read shapes must remain optional on `Tenant` because list payloads do not eager-load these relations; the write contracts remain `{ working_days: WorkingDay[] }` and `{ owner_ids: number[] }` with replace-all semantics.
- Required states: seven ordered weekdays with missing API days filled closed, explicit never-configured hours, identifiable pre-selected owners with removal support, and explicit zero-owner state.
- Required gates are app/spec TypeScript, full Angular Vitest, and generated-type drift only. Build and dev server are forbidden.
- Verified backend route/controller: `Modules/Tenant/routes/admin-api.php` declares `PUT /v1/tenants/update-working-hours/{id}`, `PUT /v1/tenants/update-owners/{id}`, and literal-last `GET /v1/tenants/{id}`; `TenantController::showWith()` now returns `['workingHours.slots', 'owners']`.
- Verified tenant show resource: `Modules/Tenant/App/resources/Admin/Tenant/TenantResource.php` conditionally emits `working_hours` through the admin `WorkingHourResource` and `owners` through `BaseTenantAdminResource`. `working_days`, `day_off`, `tenant_admins`, `created_by`, and `updated_by` remain absent because the controller does not eager-load them.
- Verified working-hour resource: each item is `{ id, day, day_name, is_open, slots }`; slots are `{ id, from, to }` mapped from database `start_time`/`end_time`; a falsy/closed `is_open` emits `slots: []` through the explicit third `when()` argument.
- Verified owner nested resource fields: `{ id, tenant_id, role_id, name, email, image_url, is_active, blocked, is_owner, deleted_by_user_at, created_at, updated_at }`, plus optional `role` and `tenant` only when those relations are themselves loaded. The tenant show eager-loads only `owners`, so nested role/tenant are absent.
- Verified write requests remain unchanged: hours require a `working_days` array with integer `day`, `is_open` in `0,1`, array `slots`, and `H:i` `from`/`to`; owners require `owner_ids` as an array of existing tenant-admin integer IDs. The owners request does not enforce a minimum item count.
- The master plan still carries obsolete OPEN-11/OPEN-16 claims and must mark them resolved by the refreshed eager loads while preserving separate OPEN-14/OPEN-17 client-validation concerns.
- `Modules/Core/App/Models/WorkingHour.php` casts only `day` to the int-backed `WeekDay` enum; `is_open` is an uncased unsigned tinyint. The admin resource therefore emits `day` as enum backing integer `1..7` and `is_open` as raw `0|1`, not a JSON boolean.
- `UpdateTenantOwnerRequest` uses `required|array` without `min:1`; the old frontend B-003 empty-array rejection contradicted source. The editor/service must permit `owner_ids: []` so the last owner can be removed and a legitimate zero-owner set can be saved.
- The existing Tagus chips-autocomplete composition and the application's Tagus-derived `InfoCardComponent`/`EmptyStateComponent` cover all new UI states without new visual tokens or bespoke state markup.
- Implementation approach: the shared working-hours editor takes a signal input and resets seven enum-ordered form groups without marking them dirty; missing API days are closed. Owners are projected from embedded owner resources into name/email options, compared by sorted ids against a baseline, and remain removable even when the operator cannot load additional administrator candidates.

## Current-backend realignment task (2026-08-22)

- Binding guidance re-confirmed: the refreshed in-repo Laravel module is the only API contract; `/tagus` is the only visual source; list resources and route/controller source override all existing TypeScript and prose.
- The current task must preserve the already-dirty feature worktree, use signals/OnPush and feature API services, keep exact bilingual key parity, avoid generated-file edits, and run only the four requested gates (no build or serve).
- The lifecycle toggle's backend permission must be mirrored even where its semantics are mismatched: activation remains gated by the endpoint's `tenant-admins.destroy` permission and the mismatch is report-only.
- Master-plan §§0–8 re-confirmed the response-envelope distinction: paginated resources normalize `data.data[] + pagination`, whereas reference/dropdown collections should retain their actual unpaginated shape through a typed API-service boundary. Cross-tenant filters remain URL-backed, and owning-tenant identity should come from the entity payload where available.
- The shared Tagus-derived card/chip/dialog primitives and existing global styles are the correct UI vocabulary for this task; no new palette/layout convention is needed for the owner chip, audit card, role-filter treatment, or activation confirmation.
- Master-plan §§9–16 explicitly list `/tenant-roles/all` as the tenant-role dropdown endpoint, require integration/contract coverage for every feature API service, and require cross-tenant filters to remain scoped and server-backed. Existing F005 open questions are historical prose and must be updated where the refreshed backend has resolved old list-resource drift.
- The current definition of done reinforces exact backend route verification, generated permission gating, light/dark/RTL-compatible shared primitives, feature documentation, and a repository-wide no-`X-Tenant-ID` audit.
- Verified route/controller contract: `GET /tenant-roles/all` is literal-first, auth + `tenant-roles.show`, and returns `successResponse(TenantRoleResource::collection($data))`; tenant-admin lifecycle remains `POST /tenant-admins/{id}/deactivate`, implemented with `toggleIsActive()` and gated by `tenant-admins.destroy`.
- `BaseTenantRoleResource` now emits only `id`, `name`, `description`, `permission_type`, and conditionally-present `admins_count`; list permissions are gone.
- A source discrepancy needs deeper tracing before implementation: the refreshed `TenantRoleController::getAllWithoutPagination()` currently calls `request()->only(['search'])`, not `tenantId`, despite the requested behavior stating that `/tenant-roles/all` accepts `tenantId`. The service/repository/filter path must be inspected before deciding whether sending `tenantId` is an implemented or ignored backend contract.
- `TenantAdminController::indexSelected()` now selects exactly `id`, `tenant_id`, `birth_date`, `role_id`, `name`, `email`, `image`, `is_active`, and `blocked`; index eager-loads `role` and `tenant`. Username and phone are detail-only.
- The checked-in refreshed source currently contradicts two explicit task assertions: `BaseTenantAdminResource.php` still includes `username`, `phone`, `is_owner`, `created_at`, and `updated_at` (even though `indexSelected()` does not select most of them), and Admin `TenantRoleController::getAllWithoutPagination()` still omits `tenantId` from its filter array. The frontend must not pretend ignored query parameters work; continue tracing repository/tests/history before selecting a safe implementation.
- `TenantAdminResource` declares the expected detail-only fields plus embedded `tenant`, `created_by`, and `updated_by`, but each relationship is conditional on eager loading. The Admin controller's local `showWith()` currently lists only `role` and `address`, so BaseController/model behavior must be checked to verify those objects are actually loaded on show.
- `TenantRoleResource` (used by `/tenant-roles/all`, not `BaseTenantRoleResource`) includes `permissions`, `admins_count`, timestamps, and conditional translations. Therefore the endpoint's source response element is full `TenantRoleResource`, contrary to the task's statement that it returns `BaseTenantRoleResource`; a dedicated list-all DTO may still intentionally project only base fields, but the backend source does not.
- `CustomBaseRepository` applies only explicitly passed filters/relations/selections. `TenantRoleService::getAllWithoutPagination()` forwards its filter array unchanged, so the Admin controller's omission of `tenantId` definitively means that query parameter is ignored by the current source.
- `BaseController::handleShow()` loads only a concrete controller's `showWith()`/`showSelected()`/`showWithCount()`. `TenantAdmin` has no default `$with`; therefore the Admin detail endpoint as currently wired does not emit conditional `tenant`, `created_by`, or `updated_by`, despite declaring them in `TenantAdminResource`.
- The in-repo backend itself is a dirty nested Git worktree at `2ff3ab78`; several TenantAdmin base-resource files are untracked, including `BaseTenantAdminResource.php`. The source files remain read-only for this task, but their dirty/untracked status explains why commit history alone cannot resolve the prompt/source mismatch.
- Bounded backend diffs confirm the refresh changed list eager-loading from `role` to `role,tenant`, removed permissions from `BaseTenantRoleResource`, and added detail `tenant`/audit keys to `TenantAdminResource`, but did not change Admin `showWith()` or Admin role-all tenant filtering. `BaseTenantAdminResource` is entirely untracked, so its current contents have no tracked baseline.
- Frontend drift is concrete: `TenantRoleListItem` still requires `permissions` and `admins_count`; list columns/delete copy read `admins_count`; all fixtures include list permissions. Detail correctly needs permissions, so the model must separate base list fields from detail-only fields rather than removing permissions globally.
- `TenantAdminListItem` currently carries detail/non-resource fields (`birth_date`, self-deletion/login timestamps) and optional username/phone/audit fields. The service fixture asserts those stale list fields. The list UI itself does not render username/phone, limiting consumer changes mostly to models/fixtures.
- The tenant-admin form performs two role requests per tenant: its entity source uses paginated `list()` while `loadRoleAvailability()` separately requests page 1/per-page 1. The list component additionally fans out paginated role calls across every tenant when unscoped.
- Current detail models incorrectly type embedded `role` as full `TenantRole`, although `TenantAdminResource` now embeds `BaseTenantRoleResource`; detail fixtures consequently claim role permissions/timestamps/translations that the embedded resource does not return.
- `FilterBarComponent` exposes only supplied definitions; it has no disabled/hint contract on individual filters. The simplest supported and honest tenant-admin list treatment is therefore to omit the role filter until `scopedTenantId` or URL `tenantId` is set, exactly as the task permits.
- Tenant-admin list already clears `roleId` whenever the tenant selection changes, which should be retained. Removing the role definition while unscoped also requires ensuring stale URL `roleId` does not remain live without a tenant.
- The form's current availability subscription starts immediately when tenant changes, while the picker source is a second cold HTTP call. To meet the one-request rule, load the unpaginated roles once per tenant, derive availability from that response, and expose the loaded options through the picker source (with local search over the unpaginated collection).
- Exact filter-bar API confirms individual definitions support only select/entity shape, label, options/source, and placeholder—no disabled or hint metadata. Omitting the role definition is therefore preferable to inventing shared UI API outside this task.
- The form template renders the role picker for both `loading` and `available`; a signal-backed local option source can remain mounted during the single request, while existing `needs-tenant`, `empty`, and `error` copy remains unchanged.
- Relevant Tagus sources are confirmed at `pages/profile/{profile,personal-info,stats}` for header/info composition and `ui-kit/{badges,menus}` for chips/action menus. Existing shared `detail-header`, `info-card`, `status-chip`, `action-button`, and confirm primitives remain the implementation layer.
- Tagus personal-info uses titled cards with bordered label/value rows, matching `app-info-card`; Tagus badge variants match `app-status-chip`; Tagus icon menus and Remix icons match the existing row menu. No new detail or action styling is necessary.
- `createTenantAdminActions()` already centralizes confirm/mutate/toast/reload and is the correct place for a non-destructive `confirmActivate()` that calls the same toggle method as deactivate.
- Tenant-admin detail currently injects `TenantLookup` only for tenant-name fallback. Once the embedded tenant is authoritative, that dependency and extra dropdown fetch can be removed; the existing shared header has a chip projection and the card grid has room for an audit info card.
- Lifecycle branches are already mutually exclusive for restore/deactivate. Adding the final inactive `@else` branch on both list and detail yields the required self-deleted → restore, active → deactivate, inactive → activate ordering.
- `ApiClient` unwraps a bare array in envelope `data` directly without pagination normalization, so `/tenant-roles/all` should be typed as `Observable<TenantRoleListItem[] | undefined>` (or readonly equivalent) and call `api.get<TenantRoleListItem[]>('tenant-roles/all', ...)`.
- `BaseTenantResource` emits `id`, `code`, `type`, `is_active`, `email`, `phone`, `image_url`, `name`, `slug`, `created_at`, `updated_at`, plus optional `users_count`. The existing `TenantAdminTenantSummary` omits `type`, timestamps, and optional count, so detail model alignment should reuse/extend the existing tenant model shape if available.
- The existing `TenantListItem` intentionally models a different selected list projection and therefore cannot be reused verbatim for the embedded base tenant; a dedicated exact `TenantAdminTenantSummary` remains appropriate and must add `type`, `created_at`, `updated_at`, and optional `users_count`.
- Repository precedent exists in `RolesApiService.listAll(): Observable<Role[] | undefined>` for bare non-paginated collections. The tenant-role method should match that convention rather than introducing a pagination wrapper.
- Tenant-role list consumers of optional `admins_count` are the table cell and delete-confirm copy. The table should render the established empty-value wording when absent; the confirm should use a new generic prompt without a fabricated count when absent, preserving the counted prompt when present.
- Required new bilingual strings are activation label/title/prompt/success, owner chip, audit card/created-by/updated-by/type formatting as needed, and the count-unavailable tenant-role delete prompt. Both catalogues currently share the same nested structure and must remain key-identical.
- Existing list/detail specs cover permission-specific lifecycle visibility but only active and self-deleted states. They need an inactive fixture and assertions that Activate is mutually exclusive with Restore/Deactivate and remains gated by `tenant-admins.destroy`.
- A further prompt/source inconsistency is material: row restore requires `deleted_by_user_at`, and the current frontend uses it, but the checked-in untracked `BaseTenantAdminResource` does not declare it. To preserve the explicitly required self-deleted → Restore branch, the frontend list contract must retain a non-optional nullable `deleted_by_user_at` despite that source omission; this must be called out as backend drift left unfixed.
- Based on the explicit task and required row actions, the intended tenant-admin list projection is treated as `id`, tenant/role ids, name/email/image/status/owner/self-deletion/timestamps, embedded base role, and embedded base tenant. Remove list-only claims for username, phone, birth date, and last-login time; make actually used list fields non-optional.
- `EntitySelectComponent` loads its source only on init/search; it will not automatically re-read a signal-backed local source when HTTP options arrive. The form should explicitly show a role-loading state, subscribe once to `listAll`, then mount the picker when the option signal is ready.
- Remixicon confirms `ri-user-add-line` exists and is distinct from existing restore `ri-user-follow-line` and deactivate `ri-user-unfollow-line`; it is the non-destructive activation icon.
- Feature docs are materially stale: they claim paginated form roles, cross-tenant role fan-out, lookup fallback on detail, and no activation. Both documents need contract and verification-section updates after gates.

## Shared detail-page primitives task (2026-08-22)

- The task is a presentation-layer refactor: API services, endpoints, payloads, and query parameter contracts are explicitly out of scope.
- The shared implementation must follow the existing `inline-state` architecture: thin standalone public components/compositions with Tagus chrome owned by a global partial rather than repeated component SCSS.
- `tenant-detail` is authoritative for refresh semantics and asynchronous permission-safe deep-link resolution; `role-detail` is authoritative for non-stretched/start-aligned Material tabs and count labels.
- Only role and tenant details retain tabs. The other four pages must use the shared shell/header/info blocks without gaining tab navigation.
- Existing business-specific compositions remain local: tenant stats, grouped role permission chips, and branch location/map content.
- Required validation is exactly app TypeScript, spec TypeScript, and the full Angular/Vitest suite; build and serve are forbidden for this task.
- The master plan assigns shared presentational UI to `shared/components`, global Tagus styling to `src/styles` partials, signals to view state, and component tests to the shared layer. Its manual QA matrix explicitly includes light/dark, RTL, mobile/tablet/desktop, and loading/error/not-found states.
- The existing worktree contains extensive staged and unstaged feature-005 changes, including the current tenant detail/tab implementation. All edits for this task must preserve those changes and be reviewed as incremental diffs, not reset or replaced wholesale.
- Tagus tokens available for this refactor include the existing font families, `--heraBlueColor`, `--aareRiverColor`, `--blackColor`, `--paragraphColor`, `--whiteColor`, `--transition`, and `--borderBoxShadow`; responsive guidance already requires stacked/wrapping treatments below tablet widths and global `.rtl-enabled`/`body.dark-theme` compatibility.
- The master plan explicitly maps detail-screen building blocks to Tagus cards, tabs, chips/badges, error/404 states, Remixicon, and the global shared layer. No new palette, radius, shadow, or third icon family is justified.
- Baseline per-page detail SCSS is 950 lines total: role 230, tenant 236, admin 251, tenant-branch 112, tenant-admin 59, and tenant-role 62. Final reporting must calculate deletions per page against those exact counts.
- `InlineStateComponent` and its empty/error/not-found wrappers are standalone OnPush components with all visual chrome in `styles/_tables.scss`; the new detail primitives should use the same global-partial ownership model.
- `EntityCardComponent` already owns the Tagus `mat-card.tagus-card` header/title/action composition and should remain unchanged. `InfoCardComponent` can compose it and project custom rows without creating another card header.
- `PageStatus` is exactly `loading | ready | error | not-found`. The current `createListQueryResetPatch(...filterSpecs)` already resets generic page/search/sort keys plus every feature key derived through `filterKeys`, so `DetailTabsComponent` only needs to accept and use caller-supplied specs.
- Tagus list actions use `.dot-btn` plus `.dotMenu.two.monthMenu`, while shared card-header actions already use a wrapping `tagus-card-header-actions` row. For the tenant hero, wrapping the projected buttons and slide toggle is the faithful existing toolbar pattern; coercing a projected toggle into a dot menu would change semantics/content and require the shell to know feature actions. The shared header should therefore wrap at mobile rather than invent an automatic overflow menu.
- Global `_tables.scss` already owns `.tagus-dl`, `.user-info`, loading/inline states, toolbar actions, dark-mode variants, and mobile definition-row stacking. The new shared detail rules belong in this same partial.
- Tenant detail currently has the correct refresh distinction: same-id reload sets `refreshing`, leaves `status` ready and the entity mounted, and only an initial/different-id load clears it. Its hero and tab card separately apply identical opacity/pointer-lock/reduced-motion rules; `DetailPageComponent` can own that once around header plus ready body.
- Tenant detail's four descriptors and three embedded filter specs can move unchanged into `DetailTabsComponent`; its component-local raw query-param signal plus visible-tab computed logic is the exact async-session-safe algorithm the shared component must preserve.
- Role detail currently has an always-mounted placeholder hero, a once-set tab signal/index calculation, and only resets page/per-page. Migration should preserve the placeholder hero but adopt the shared computed visible-tab resolution and caller-supplied reset patch; its admins count remains a reactive descriptor `count`.
- A practical lazy-content API is one directive co-located with `DetailTabsComponent`: callers project `<ng-template appDetailTabContent="id">`, the component queries templates by stable id, and each Material tab stamps the matching `TemplateRef` inside `matTabContent`. This keeps the public system at four components while allowing truly data-driven tabs.
- Admin detail repeats tenant's person hero, status-toggle/action grouping, and Tagus `single-stats-box` geometry. The shared header can own the former; the globally shared Tagus detail partial can own the latter while the page retains its failed-login warning state and exact three stat cards.
- Admin's two definition-list cards contain many custom values (mailto/tel, `<bdi>`, UTC date, role link/test id), so `InfoCardComponent` needs a custom-row projection slot in addition to ordinary data rows; the page should keep these semantic renderings rather than flatten them to strings.
- Tenant branch detail's two-column masonry, map, localized address label, tenant identity card, and locale-aware `<bdi>` content are genuine business/layout differences. Keep the grid/map/address-label rules page-specific, but migrate its shell/header and titled definition-list cards to the shared primitives.
- Tenant-admin detail already uses shared cards but places actions in the card header and identity inside the body. Migration should move both into `DetailHeaderComponent`, keep all lifecycle permission gates/test IDs/query context intact, and replace its generic two-column CSS grid with the Tagus Bootstrap `.row/.col-xxl-6` system already used by tenant/admin detail pages.
- Tenant-admin's four titled cards are strong `InfoCardComponent` consumers; most rows require custom `<bdi>`/date/chip rendering, so projection is essential even when a card has no plain input rows.
- Tenant-role detail must gain the requested icon-fallback hero without tabs. Its current role-name card, six field rows, permission matrix/all-grant/empty content, edit/delete gates, confirmations, and tenant-scoped return query must remain; only the shell/header/info-card presentation changes.
- Existing tenant-detail specs directly assert page-owned `visibleTabs`, `activeTab`, `selectedTabIndex`, and `onTabChange`; after extraction those assertions must target the real `DetailTabsComponent` instance and preserve all deep-link, permission-filter, reset-patch, and lazy-fetch strength.
- Existing page specs strongly cover content, test IDs, permission hiding, confirmations, 404/session behavior, and lazy child fetching. Selector changes should be limited to moved shared host classes (for example `.app-detail-header` / `.app-detail-tabs`) and should add refresh-preservation coverage to pages that previously lacked it.
- Tenant-admin and tenant-role specs use intentionally minimal `ActivatedRoute` stubs (some omit `snapshot` or `queryParamMap`). Migrations should either keep page route reads tolerant or update the fixture only where the shared primitive genuinely requires the real route contract; assertions must not be weakened.
- Confirmed Tagus provenance paths for the shared chrome are `pages/profile/profile`, `pages/profile/stats`, `pages/profile/personal-info`, `ui-kit/tabs`, and the existing list dot menus. These are the sources to cite in comments/findings.
- Tagus `personal-info` uses a titled `tagus-card`, 115px bold leading label, muted value, hairline separators, 90px/mobile stacking, 150px at wide screens, and dark separator swap; the existing global `.tagus-dl` already faithfully ports this geometry for `InfoCardComponent`.
- Tagus `stats` supplies the 60px/50px icon tile, 18px/15px logical title gap, hera-blue hover, 10px/5px radius and responsive typography. Moving the already-ported duplicate rule into the global detail block preserves provenance and RTL through logical properties.
- Tagus `ui-kit/tabs` confirms custom labels plus `mat-stretch-tabs="false" mat-align-tabs="start"`; the shared tabs should add only existing app requirements (stable id query sync, permission filtering, count, and lazy templates), not visual invention.
- Final action-overflow decision: use the existing wrapping Tagus card-header action row, not a dot menu. This handles tenant detail's four buttons plus slide toggle at mobile widths, keeps the state control visible, and avoids teaching a generic projection shell feature-specific menu semantics.
- Final page-specific exceptions retained intentionally: role grouped permission chips; tenant and admin profile stat tiles; tenant-branch masonry, localized address label, and map; tenant-role permission matrix/all-grant section. These are business compositions rather than shared detail chrome.
- Final validation is green: application/spec TypeScript pass, focused detail regression passes 10 files / 55 tests, full suite passes 108 files / 676 tests, locale catalogues remain identical at 828 keys, and scoped diff checks pass.

## Tenant-detail tab-state follow-up (2026-08-22)

- The real exported embedded-list specs are `TENANT_BRANCH_FILTER_SPEC`, `TENANT_ADMIN_FILTER_SPEC`, and `TENANT_ROLE_FILTER_SPEC`.
- `filterKeys(spec)` already exists in `src/app/shared/utils/list-query.ts`; the new reset helper can compose it with the generic `page`, `per_page`, `search`, `sortBy`, and `sortDirection` keys.
- Role detail already uses URL-backed stable tab ids, `matTabContent`, non-stretched/start-aligned Material tabs, and icon/label/count templates; tenant detail should converge on that implementation without changing role detail.
- Existing branch/admin/role routed list components already have Tagus-consistent refresh-opacity treatment in their bodies, which is a useful precedent for keeping mounted content visible during refresh.
- The worktree contains extensive staged and unstaged feature-005 changes owned by the user/orchestrator. This follow-up must edit only the explicitly scoped tenant-detail, wrapper, shared-helper, and spec files and must not disturb unrelated state.
- Tenant detail currently stores a numeric selected index and derives an id from it; the constructor subscribes only to `paramMap`, so there is no `?tab=` read path.
- Every reload currently calls `status.set('loading')`; because the whole template is gated on status, this unmounts both hero and tabs even when a tenant is already loaded.
- Each wrapper's `active` input exists solely to drive a one-item `@for`; once the parent uses Material `matTabContent`, the wrapper can directly render the canonical list and the wrapper specs should assert only tenant scoping/input forwarding.
- The existing role-detail `selectTab` skips navigation when the target id is already active. Tenant detail should retain that guard so Material initialization does not erase list params before a real user tab switch.
- The feature-filter union currently deduplicates to `tenantId`, `roleId`, `isActive`, `blocked`, and `deletedByUser`; deriving from all three specs is still required so future spec additions are reset automatically.
- Navigation's exact matching RemixIcon names are `ri-store-2-line` (tenants/overview), `ri-map-pin-line` (branches), `ri-user-star-line` (tenant admins), and `ri-user-settings-line` (roles).
- Tagus `ui-kit/tabs` confirms custom `mat-tab-label` templates and `mat-stretch-tabs="false" mat-align-tabs="start"`; role detail is the in-app implementation reference for combining those patterns with Material-deferred content.
- Tenant-detail tests currently provide no `queryParamMap`, so the fixture must be upgraded to a query-param subject and cover absent/valid/invalid/unauthorized ids, id-to-index mapping, reset navigation, and refresh preservation.
- The final reset helper is variadic and returns a fresh `Record<string, null>`; it owns only the five generic keys and derives all feature keys through `filterKeys`, using a `Set` to deduplicate shared keys such as `tenantId`.
- Refresh keeps the existing `PageStatus` at `ready`, sets a separate `refreshing` signal, and reuses the list-page `opacity: 0.65`/pointer-lock treatment on the hero and tabs with `aria-busy`; initial loads still use the existing loading block.
- Count badges were not added because the tenant detail contract exposes no branches/admins/roles totals. The role-detail pattern itself renders its badge conditionally, so showing invented or misleading counts would violate the API contract.
- Final validation is green: app and spec TypeScript checks pass, all four focused gates pass, the full suite passes 104 files / 661 tests, and locale parity is 828/828 with no differing keys.

## Follow-up Scope (2026-08-22)

- `prompt.md` requests four repository changes: navigation/tenant-detail Roles access; exact parity between global and tenant-scoped Branches/Admins lists; current backend/live-response validation for all feature-005 pages; and focused deduplication/cleanup.
- Sidebar target is exactly `Tenancy → Tenants, Branches, Tenant Admins`; Tenant Roles must remain deep-linkable but have no sidebar item.
- Tenant-detail tabs must retain the global columns (including `id`), filters, sorting, pagination, states, actions, and create CTA while forcing the parent tenant and hiding tenant selection.
- The prompt authorizes touched tests, but repository instructions explicitly prohibit build or dev-server commands unless separately requested; validation will use tests/type-check/static audits only.
- The architecture requires feature API services as the only HTTP layer, signals for component/UI state, URL-backed cross-tenant filters, and shared Tagus-derived table/filter/state components.
- Permission checks belong on routes, actions, and nav items, while server authorization remains authoritative; 403 and 404 must retain their distinct non-logout behavior.
- Global tenant selectors are valid on central-admin lists/forms, but an embedded tenant-detail list should force its parent tenant and remove the selector rather than inventing a tenant header.
- Paginated responses normalize from the backend envelope's `data.data[]` plus `pagination` into `Paginated.items`; feature components should never bind the raw envelope.
- The master plan already places Tenant Admins, Tenant Roles, and Tenant Branches together under the tenancy surface, and defines `<app-data-table>`, `<app-filter-bar>`, tenant select, empty/error/skeleton, confirm dialog, and status chip as reusable building blocks.
- Detail tabs should compose the existing Tagus tab/card/table primitives and the same server-side list contracts; they must not copy Tagus's client-side data behavior.
- The current backend inventory explicitly lists `/tenant-admins/tenant/{tenantId}`, `/tenant-roles/all`, and `/tenant-branches/tenant/{tenantId}` as special routes, but exact literal-first order and middleware still need reinspection in source.
- The worktree already contains a large uncommitted feature-005 implementation plus documentation/spec/i18n changes; follow-up edits must preserve these changes and stay tightly scoped.
- Existing list-view helper files already exist for branches, admins, and roles, and existing tenant-detail tab components exist for branches/admins. The likely path is to elevate those helpers/components rather than introduce a new parallel list framework.
- No tenant Roles tab component currently exists, so Task 4 requires a new tenant-detail composition while preserving `/tenant-roles` routes for deep links.
- The existing Branches/Admins tabs are stripped-down bespoke implementations: local `TabStatus`, direct subscriptions, only pagination, no filter/sort/action menus, and reduced columns. This is exactly the duplication and parity gap named in the prompt.
- Global branch/admin pages already centralize table columns and list querying through `ListPageController`, but their templates and component classes are not presently configurable for a fixed tenant scope.
- Global admin list actions currently expose only view/edit/delete in its visible template, despite the prompt requiring deactivate/restore/delete parity as permitted. Existing lifecycle methods/tests must be inspected before changing actions.
- Role list already requires a tenant, has the correct role columns/filter/search/sort/actions, and forwards `tenantId` to create. Making it embeddable with a fixed scope is likely safer than recreating it as a third tenant tab implementation.
- The branch global helper includes owning-tenant; scoped reuse needs a column factory option that omits only the redundant tenant column while retaining `id`, identity, address, and actions.
- The feature API services already provide tenant-scoped methods (`listByTenant`) and strip a duplicate tenant filter from those calls; this is the correct HTTP boundary for embedded lists.
- Branches have no active-state field or toggle in the current backend contract. Their real list filters are search and tenant only, and the global list intentionally has no sorting; prompt wording “active, etc.” cannot override this source-of-truth contract.
- Tenant admins support server filters `search`, `tenantId`, `roleId`, `isActive`, `blocked`, `deletedByUser` and sort only by `id`/`created_at`/`updated_at`.
- Current admin lifecycle endpoints are `POST /tenant-admins/{id}/deactivate` (destroy permission) and `POST /tenant-admins/{id}/restore-account` (update permission). The global list currently omits these actions, so parity work should improve the shared final shape rather than merely copy its current omission.
- No live credentials are stored in the repository. Development points at `http://localhost:80/api/admin/v1`; reachability can be checked read-only, but authenticated response verification will require an existing session or seeded account outside repository state.
- TenantAdmin routes are literal-first for `/list-dropdown`, `tenant/{tenantId}`, import/export, then `/{id}`, preventing numeric-id capture of special paths.
- Existing form flows already prefill tenant from `?tenantId=`. Tenant Admin create also supports `lockTenant=1`; Tenant Role create currently prefills but does not lock the tenant selector, and edit return navigation loses tenant context because role resources omit tenant ownership.
- Existing tenant-detail tab tests cover lazy loading and tenant preselection but explicitly assert reduced columns; these tests must be rewritten to assert parity (`id`, filters, actions) instead.
- Current TenantAdmin source has changed since the earlier 005 audit: `indexSelected()` now includes username, phone, birth date, owner/self-deletion flags, last login, and timestamps. The UI can still keep a readable thin table, but TypeScript contract fixtures must no longer claim those fields are impossible on list responses. Detail remains the only place for verification timestamps, failed-login counters, profile/address, and creator/updater relations.
- TenantAdmin collection shape is exactly `{data, pagination}` inside the success envelope; role collection has the same shape. Role list rows are `id/name/description/permission_type/permissions/admins_count`; role detail adds timestamps/translations. Role resources still omit `tenant_id`.
- `permission_type` reads as generated int enum `1|2`, while role create/update requests require `all|custom`; the existing service conversion matches this.
- Tenant Admin create/update both require `tenant_id`, correlated `role_id`, name/email/phone, strong password rules (password nullable only on update), 0/1 states, and optional nested address; avatar max is 15,000 KB.
- Tenant Role create requires `tenant_id`; update deliberately excludes it. Names remain globally unique per locale at backend validation level.
- Tagus confirms the current tenant detail composition: `mat-tab-group` inside a `tagus-card`, with table/card content inside each tab. Its customer/member tables use identity blocks, status badges, and dot-menu row actions; the application's existing shared components already port these patterns with server paging and responsive cards.
- No new palette, spacing, table, or tab convention is needed for this follow-up. The correct visual work is reuse of the existing Tagus-derived list components inside the existing Tagus tab shell.
- `prompt.md` intentionally supersedes feature-005's old FR-001/US6 information architecture: the old Tenant Administration group and role sidebar entry must be removed even though the historical spec still describes them.
- Deep-link CRUD routes for `/tenant-roles`, `/tenant-admins`, and `/tenant-branches` are already independently guarded and should remain unchanged; only nav exposure and tenant-detail entry points change.
- Tenant detail uses a data-driven permission-filtered tab catalogue and lazy conditional bodies. Adding Roles is a single catalogue entry plus a tenant-scoped child body, consistent with the existing Tagus tab shell.
- Sidebar smoke tests currently exercise permission filtering generically but no dedicated nav-config test asserts the requested final hierarchy; a focused nav-config spec should be added.
- Tenant-admin lifecycle confirmation code is duplicated between detail and the list's delete-only helper. A feature-level action factory can centralize deactivate/restore/delete while allowing list reload versus detail navigation/not-found outcomes.
- The admin list model is stale relative to the current backend and should acknowledge the now-selected username/phone/owner/self-deletion/login/timestamp fields plus the eager-loaded tenant summary, while keeping sensitive/detail-only verification/profile/address/failed-login data out.
- The cleanest parity implementation is to make each existing global list component accept an optional fixed tenant input and embed that same component from lightweight lazy tab wrappers. Initial input timing requires constructing `ListPageController` in `ngOnInit` with explicit route/router/destroy dependencies; this is preferable to maintaining separate tab state machines and templates.
- Navigation i18n already has reusable `nav.tenantAdmins` and `nav.tenantRoles` labels; only a tenant-detail Roles tab label is missing. `nav.tenantAdministration` can remain in catalogues only if referenced elsewhere, but the nav config must stop using it.
- Branch create already treats any `?tenantId=` entry as fixed: it preselects and disables the tenant control. Admin create needs `lockTenant=1`; role create will be brought to the same fixed-scope behavior.
- `ListPageController` is used by six routed lists and currently injects its dependencies internally. Adding an optional explicit dependency bundle is backward-compatible: existing callers/tests keep injection-context construction, while reusable scoped lists can initialize it in `ngOnInit` after inputs are bound.
- The existing feature documentation still described the previous sidebar hierarchy and bespoke tenant tabs. It must be updated to name the canonical fixed-scope lists and the tenant-detail-only Roles entry.
- Passing `{ queryParams: { tenantId: null } }` on unscoped return navigation changes Router call shape and needlessly serializes scope intent. Return helpers should omit navigation extras entirely when no positive tenant context exists.
- The configured Laravel base URL is reachable: unauthenticated probes to tenant admins, roles,
  and permissions all return 401. This validates the current route paths and guard boundary but
  cannot validate authenticated response bodies without a seeded account or existing authorized
  session, neither of which is stored in repository state.
- Final automated regression after the scoped-navigation correction is green: 103 Vitest files,
  656 tests. Locale catalogues parse and have identical 828-key sets; generated type drift is clean.

## Requirements

- Implement tenant roles and tenant administrators from `specs/005-tenant-administration/`.
- Preserve feature 004's entity filter, tenant-detail tabs, owners editor, and single tenant-admin service.
- Use only the in-repo Laravel backend for API truth and Tagus for visual design.
- Follow TDD tasks, permission gating, URL-backed filters, server paging, i18n/RTL, and teardown rules.
- Deliberately exclude tenant-admin export/import and tenant-role export.

## Research Findings

- Feature 004 is present in the repository and its minimal `TenantAdminsApiService` exists.
- Feature 005 checklist passed 16/16.
- The task graph contains 62 unchecked tasks across setup, roles, administrator screens, lifecycle, integration, and polish.
- Tenant roles do not expose a tenant relation; their list must be explicitly tenant-scoped.
- Tenant permissions are opaque strings and are not platform `PermissionKey` values.
- Tenant-admin list and detail shapes differ materially; sensitive/detail-only fields must not appear in the list.
- The mandatory `Laravel-Multitenancy-Ecommerce-Single-DB/` checkout was absent and has now been restored at the exact git-ignored in-repo path from the available sibling source. Required TenantAdmin, Tenant, BaseModule, config, and documentation files are present.
- Backend route/controller inspection confirms role CRUD at `/tenant-roles`, auth-only catalogue at `/tenant-permissions`, admin CRUD plus literal-first by-tenant and lifecycle routes at `/tenant-admins`, and no usable export/import retrieval routes.
- Backend resources confirm tenant roles expose neither `tenant_id` nor `tenant`; tenant-admin list rows expose `tenant_id` but omit detail-only fields through `indexSelected()`.
- Backend form requests confirm role create-only `tenant_id`, role write grant words (`all`/`custom`), tenant-correlated `role_id`, per-tenant admin uniqueness, 15,000 KB avatars, numeric booleans, and optional nested address rules.
- Backend filters implement all six admin filters and both role filters. Tenant role/admin sorting inherits BaseController's `id`/`created_at`/`updated_at` whitelist.
- `TenantRoleController` explicitly applies `tenant-roles.show` to both `index` and `getAllWithoutPagination`. The auth-only tenant-permission catalogue cannot populate an administrator's required role selector because it contains permission keys, not role entities. This makes C-009/T039 impossible against the source-of-truth backend and is tracked as F005-OPEN-19.
- `BaseTenantRoleResource` no longer exposes permissions and emits `admins_count` only when the count was loaded; list consumers must not assume either field is present.
- The current `getAllWithoutPagination()` implementation contradicts the requested refreshed picker contract: it whitelists only `search` and serializes `TenantRoleResource::collection`, even though the frontend requires a tenant-scoped base collection under bare envelope `data`.
- The current tenant-admin backend sources are internally inconsistent: the untracked base resource still contains username/phone and omits self-deletion, `indexSelected()` omits owner/lifecycle/timestamps, and `showWith()` does not load tenant/createdBy/updatedBy even though the detail resource declares them.
- The `/tenant-admins/{id}/deactivate` action is a bidirectional `toggleIsActive()` call but is authorized with `tenant-admins.destroy`; the frontend must use that permission for both directions until the backend is corrected.

## Technical Decisions

| Decision                                                                      | Rationale                                                                                                                                                              |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use the feature task phases as implementation checkpoints                     | Keeps dependencies and TDD ordering explicit                                                                                                                           |
| Resolve tenant names through a session-cached dropdown projection             | Avoids one request per administrator row and satisfies SC-011                                                                                                          |
| Scope role selectors by chosen tenant and clear stale roles on tenant changes | Enforces the backend's tenant/role correlation before submission                                                                                                       |
| Omit bulk job methods entirely for tenant admins                              | Dispatch-only backend routes cannot deliver a status, preview, or download                                                                                             |
| Do not simulate C-009 role-selector access                                    | The verified backend denies every role-entity list without `tenant-roles.show`; the form exposes a translated unavailable state and the contract conflict remains open |

## Issues Encountered

| Issue                                                                                                          | Resolution                                                                                                          |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| The persisted Spec Kit feature pointed to 004                                                                  | Re-pinned `.specify/feature.json` through the prerequisite script to feature 005                                    |
| Required backend reference checkout was absent                                                                 | Restored source directories at the mandated in-repo path before any backend-facing edit                             |
| C-009 conflates the auth-only permission catalogue with the permission-gated role list                         | Left T039 blocked, recorded F005-OPEN-19, and handled the role-list failure without bypassing backend authorization |
| Initial resource enumeration used `App/Http/Resources`, but this Laravel module uses lowercase `App/resources` | Corrected the path for the next targeted contract read                                                              |

## Resources

- `specs/005-tenant-administration/`
- `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/TenantAdmin/`
- `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Tenant/`
- `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/BaseModule/App/Http/Controllers/BaseController.php`
- `tagus/src/app/`
- `admin-dashboard-frontend-documentation/frontend-implementation-plan.md`
- `.specify/memory/constitution.md`

## Visual/Browser Findings

- None yet.

### Phase 18 — form validation mapping

- `createAsyncFormSubmit.fail()` accepts `validationAliases`, and the shared Laravel mapper resolves dotted control paths through `FormGroup.get()`.
- The branch form can therefore map `address.latitude` and `address.longitude` to its single `address.location` picker while allowing all other new `address.*` errors to map directly to the nested form controls.
- The mapper lives beside the form page (`pages/tenant-branch-form/tenant-branch-form-payload.ts`), not in the feature-level models folder. All production `label` dependencies are confined to the branch domain type, payload mapper, form, and detail page; remaining occurrences are fixtures/docs/translations.
- `GeoCascadeComponent` is already the project-standard correlated country/state/city control and accepts the exact nullable numeric controls needed by the nested branch address group. The tenant-admin form provides the closest in-app Tagus composition for select/phone/postal/geography fields.
- The branch locale catalogue already contains detail labels for address type, phone, postal code and geography, but the form block only has the removed address-label key. Form-specific keys and the four generated `BranchAddressType` labels must be added; stale branch-only label keys can be removed.
- The ignored backend mirror confirms why existing code is stale (old validation/resource still expose `label` and flat `*_name` fields), so it cannot describe this newer change. The user-supplied contract supersedes that stale snapshot for Phase 18. Existing tenant-admin address metadata controls are all nullable/optional, with postal code capped at 255; branch form will follow the same established behavior.
- The final frontend contract contains no branch-address `label` or flat geography-name dependency. Production and spec TypeScript checks, 75 focused branch tests, locale parity, JSON parsing, removed-field search, and whitespace validation all pass.

### Phase 20
- Country already has States/Cities/Taxes; state has Cities; tenant/vendor/role/FAQ category have partial related tabs.
- Preserve pre-existing coupon changes and .claude-flow files. User explicitly authorizes necessary in-repo backend changes for this task.
- Reuse Tagus shared detail tabs and responsive data-table chrome.

- Phase 20 completed: existing lists are reused through lazy relationship descriptors and immutable
  injected parent filters; shared column metadata supplies links in desktop and mobile cells.
- Four authorized backend controller/resource read projections now expose product categories and
  flash-sale product/variant references. Exact incremental patch saved under admin-dashboard-frontend-documentation/backend-patches.
- Full frontend regression passed 203 files / 1,374 tests. PHP lint passed all four changed backend files.
- Browser runtime inventory had no existing tabs; opening the dashboard failed because the browser
  webview did not attach. No build or dev-server command was run.

## UX polish audit (2026-09-05)
Existing motion animates every card and translates table rows; global focus ring loses to Tagus important outline resets. Dashboard already has gradient/shadow tokens, but truncates quick-link copy and runs perpetual decorative orbits. Keep theme tokens, limit movement to actual links, retain Material overlay behavior.
