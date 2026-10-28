# Tasks: Geo / Areas

`[P]` = parallelisable with its siblings (no shared file).

## Phase 0 — Backend prerequisites

- [x] **T001** Add `country()`, `state()`, `city()` `BelongsTo` relations to
      `Modules/Tenant/App/Models/BranchAddress.php`.
- [x] **T002** [P] Add the same three relations to
      `Modules/TenantAdmin/App/Models/TenantAdminAddress.php`.
- [x] **T003** Emit `country_name` / `state_name` / `city_name` behind `whenLoaded()` in
      `BranchAddressResource`.
- [x] **T004** [P] Emit the same three keys in `BaseTenantAdminAddressResource` and
      `TenantAdminAddressResource`.
- [x] **T005** Add `address.country.translations`, `address.state.translations`,
      `address.city.translations` to `TenantBranchController::indexWith()` and `showWith()`.
- [x] **T006** [P] Add the same three to `TenantAdminController::showWith()`.
- [x] **T007** Correlate `state_id` to `country_id` in `Store`/`UpdateCityRequest`.
- [x] **T008** [P] Add `exists:` + correlation to `address.{country_id,state_id,city_id}` in
      `Store`/`UpdateTenantAdminRequest`.
- [x] **T009** Backend test: `Modules/Area/Tests/Feature/CityGeoIntegrityTest.php` — mismatched pair
      → 422 on `state_id`; matched pair → 201.
- [x] **T010** [P] Backend test: tenant-admin address geography — unknown id → 422, cross-parent id
      → 422, correct triple persists and `show` carries the three name keys.
- [x] **T011** [P] Backend test: branch `show`/`index` carries the three name keys when geography is
      present.
- [x] **T012** Run `./vendor/bin/pint --test` on the touched files and the relevant
      `php artisan test` filters.

## Phase 1 — Shared foundations

- [x] **T013** `src/app/domain/models/geo.model.ts` — the nine interfaces from `data-model.md`.
- [x] **T014** [P] `src/app/features/geo/geo.permissions.ts` — 15 generated keys.
- [x] **T015** [P] `src/app/features/geo/models/geo-filters.model.ts` — all three filter specs
      and list-query types in one file (they are three declarations, not three modules).
- [x] **T016** `countries-api.service.ts` + spec — paths, verbs, whitelisted params, explicit
      dropdown `per_page`, sync export.
- [x] **T017** [P] `states-api.service.ts` + spec.
- [x] **T018** [P] `cities-api.service.ts` + spec.
- [x] **T019** `geo-lookup.service.ts` + spec — `shareReplay(1)` per level + parent + locale,
      `invalidate(level)` cascading downward.
- [x] **T020** `ExportButtonComponent` gains `mode: 'async' | 'sync'` and a sync API contract;
      blob-JSON parsing turns a 400 into an informational state. Spec covers both modes and asserts the
      async path is unchanged.
- [x] **T021** `GeoCascadeComponent` + spec — three levels, reset-on-parent-change, disabled
      dependent, empty/error states, edit-mode seeding.

## Phase 2 — Screens (US1, US2)

Revised during implementation: the three levels share one list, one form and one detail component
parameterised by the route's `geoLevel`, rather than nine near-identical page components. See
`plan.md` → Project structure for why.

- [x] **T022** `geo-level.config.ts` — everything that differs between the three levels.
- [x] **T023** `geo-actions.ts` — confirmed delete (cascade warning + best-effort child counts),
      status flip with in-flight guard, cache invalidation, per level.
- [x] **T024** `pages/geo-list-view.ts` — columns, filter definitions, sort options per level.
- [x] **T025** `pages/geo-list/` + spec.
- [x] **T026** `pages/geo-form/` + `geo-form-payload.ts` + both specs.
- [x] **T027** `pages/geo-detail/`.
- [x] **T028** `geo.routes.ts` (all three trees) + `app.routes.ts` entry + `nav.config.ts` group.
- [x] **T029** i18n `geo.*` keys in `en.json` and `ar.json`, both languages complete.
- [x] **T030** `GeoResourceService` — level dispatch for the shared screens.

## Phase 4 — Consuming screens (US3)

- [x] **T031** Extend `BranchAddress` and `TenantAdminAddress` frontend models with the three
      optional name fields.
- [x] **T032** Tenant-branch detail renders country / state / city names with a neutral placeholder;
      spec updated.
- [x] **T033** Tenant-admin detail renders the same three; spec updated.
- [x] **T034** Tenant-admin form gains the cascade, seeds from the stored address, preserves
      untouched values, maps `address.*_id` 422s; payload mapper and specs updated.

## Phase 5 — Export (US4)

- [x] **T035** Wire `mode="sync"` export into all three list screens, permission-gated, with
      per-resource filename prefixes and the empty-set informational state.

## Phase 6 — Verification and documentation

- [x] **T036** `npm run gen:types:check` — 133 generated files match; this feature adds no enum
      and no permission key, so none should have moved, and none did.
- [x] **T037** Full `ng test` run, all green. Two pre-existing guards caught
      real defects introduced along the way — the i18n catalogue guard found six unreferenced keys, and
      the `entity-select` spec caught the new `reloadToken` effect double-loading on mount. Both fixed.
- [x] **T038** `ng build` production build (the initial-bundle budget warning is pre-existing and
      unrelated: geo is entirely lazy-loaded).
- [ ] **T039** Browser verification: the three list, form and detail screens in light + dark,
      LTR + RTL, 375px + desktop. **NOT DONE — blocked, needs a human.** Every geo screen is behind
      `authGuard`, and reaching one requires signing in, which is not an action taken on the operator's
      behalf. What _was_ verified: the dev server serves the app with zero console errors after the
      change, and the production build succeeds. What remains unverified by eye: the rendered geo
      screens themselves. The risk is low but real — the screens are assembled entirely from shared
      components that are already verified in all four modes (`entity-card`, `data-table`,
      `filter-bar`, `status-chip`, `detail-page`, `info-card`, `translatable-input`,
      `location-picker-field`), the only new markup is the cascade's three-column row and two hint
      paragraphs, and the SCSS is copied from `tenant-branch-list.component.scss` with logical
      properties throughout (`padding-inline`, `margin-inline-*`) and no new colour, radius or spacing
      token. Latin-script values (`code`, `phone_code`, coordinates, ids) are wrapped in `<bdi dir="ltr">`
      and locale-resolved names in `<bdi dir="auto">` so an Arabic row cannot visually reorder them.
- [x] **T040** Renamed `admin-dashboard-frontend-documentation/features/geo-areas.md` → `area.md`, updated it to the
      delivered implementation, and fixed the two inbound links (`currencies.md`, `core-config.md`).
- [x] **T041** Recorded both deviations and three residual open questions in
      `admin-dashboard-frontend-documentation/frontend-implementation-plan.md` §14 (F006-DEV-1/2, F006-OPEN-1/2/3), and marked
      F006-OPEN-4/5 resolved.
