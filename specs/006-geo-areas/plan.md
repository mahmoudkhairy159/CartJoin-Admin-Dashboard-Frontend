# Implementation Plan: Geo / Areas

**Feature**: `specs/006-geo-areas` · **Spec**: [spec.md](./spec.md) ·
**Research**: [research.md](./research.md) · **Data model**: [data-model.md](./data-model.md) ·
**Contract**: [contracts/geo-api.md](./contracts/geo-api.md)

## Technical context

|                 |                                                                                |
| --------------- | ------------------------------------------------------------------------------ |
| Frontend        | Angular 22, standalone, zoneless, signals, SCSS, Angular Material (M3), Vitest |
| Backend         | Laravel 12 modular monolith, `Modules/Area`, guard `admin-api`                 |
| Design source   | Tagus (`/tagus`) only — ported, never re-invented                              |
| Package manager | npm (project config wins over the global Bun preference)                       |

## Constitution check

| Principle                    | How this feature satisfies it                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I — Code quality is explicit | Three feature API services extend `CrudApiService` through one shared base; no component touches `HttpClient`; permission keys come from the generated file (this feature adds no enum); `longitude`/`latitude` stay strings; the three levels share one list, form and detail component rather than nine near-identical ones, and the cascade is written once and reused. |
| II — Tests define behaviour  | One service spec per level asserting path + verb for all 23 wired operations; component specs for each list and each form; specs for the cascade control, the sync export mode, and the two corrected consuming screens; backend feature tests for B1–B3.                                                                                                                  |
| III — UX consistency         | Every screen is composed from the existing shared blocks; loading / empty / filtered-empty / error / not-found / permission-denied all present; destructive actions behind `createConfirmAction`; 422 mapped per field; unsaved-changes guard on both form routes; 404 and 403 never sign out; all copy through i18n; light + dark + RTL + mobile verified.                |
| IV — Performance budgets     | Every screen lazy-loaded; dropdown feeds cached with `shareReplay(1)` per parent + locale; consuming screens resolve names from the payload (B1) instead of one request per row; every subscription bound to `DestroyRef`.                                                                                                                                                 |
| V — Tenant boundaries        | Geography has no tenant dimension: no `tenant_id`, no `tenantId` filter, no `X-Tenant-ID` anywhere.                                                                                                                                                                                                                                                                        |

No violations. No complexity-deviation entries required.

## Deviations recorded

1. **Cascading feed** — the plan's `frontend-implementation-plan.md:629` prescribes the
   parent-scoped reads; this feature uses `…/list-dropdown?countryId=` instead, because the
   parent-scoped reads accept no filters and cap at ten rows (research R3). The three parent-scoped
   routes are consequently unwired.
2. **Pickers offer inactive rows** — rather than pinning `isActive=1`, because the admin guard is
   exempt from the active scope and hiding inactive rows makes existing records un-editable
   (research R4).

## Project structure (as built)

```
src/app/
  domain/models/
    geo.model.ts                            # Country/State/City list + detail + payload types
                                            # + AddressGeoNames for the consuming screens
  features/geo/
    geo.permissions.ts                      # 15 generated keys
    geo.routes.ts                           # three four-route trees, each carrying `geoLevel`
    geo-level.config.ts                     # everything that differs between the levels
    geo-actions.ts                          # confirmed delete (+ cascade counts), status flip
    models/geo-filters.model.ts             # per-level filter specs and list queries
    services/
      geo-api.service.ts                    # the shared half: paging, dropdown, sync export
      countries-api.service.ts              # path + filter whitelist only
      states-api.service.ts
      cities-api.service.ts
      geo-resource.service.ts               # dispatches by level for the shared screens
      geo-lookup.service.ts                 # option cache + child counts
    components/geo-cascade/                 # country → state → city, reused by tenant admins
    pages/
      geo-list-view.ts                      # columns, filters, sort options per level
      geo-list/  geo-form/  geo-detail/     # ONE component each
  shared/components/export-button/          # + mode: 'async' | 'sync'
  shared/components/entity-select/          # + reloadToken
  core/api/blob-envelope.ts                 # reads the JSON hiding inside a failed blob response
  core/models/api-error.model.ts            # + blob
  core/interceptors/error.interceptor.ts    # carries the blob instead of discarding it
```

**Revised from the original plan.** That draft listed nine page folders — three each of list, form
and detail. Writing them would have produced the largest block of copy-pasted feature logic in the
application, which Principle I forbids outright: the three levels share their envelope, paging,
filter mechanism, message-only writes, toggle and export, and differ only in columns, filter keys,
permissions, i18n namespace and which of `code`/`phone_code`/`country_id`/`state_id` the form
shows. Those differences are declarative, so they live in `geo-level.config.ts` and the screens are
written once. The route trees still look exactly like `createCrudRoutes()` output — the helper
itself is not used only because these routes need a `geoLevel` on their `data`.

The cascade also moved from `shared/components/` to `features/geo/components/`: it is bound to this
feature's API services and option cache, so putting it in `shared/` would have inverted the
dependency. Consumers import it across features exactly as the branch list already imports
`TenantsApiService`.

Plus edits to `src/app/app.routes.ts`, `src/app/layout/navigation/nav.config.ts`,
`public/i18n/{en,ar}.json`, `src/app/domain/models/{tenant-branch,tenant-admin}.model.ts`, the
tenant-branch detail screen, and the tenant-admin form + detail screens.

Backend edits are confined to the files named in `contracts/geo-api.md` plus their three test
files and one new request concern (`ValidatesAddressGeography`).

## Phased approach

### Phase 0 — Backend prerequisites (B1–B3)

Relations, additive resource keys, eager loads, correlation rules, three feature tests. Done first
so the frontend is written against the real response shape rather than a promise. `npm run
gen:types:check` is run afterwards to confirm no enum or ACL key moved (none should — this feature
adds no enum and no permission).

### Phase 1 — Shared foundations

`geo.model.ts`, `geo.permissions.ts`, the three API services with their specs, `geo-lookup.service`
with its cache, `ExportButtonComponent` sync mode with its spec, `GeoCascadeComponent` with its
spec. Nothing user-visible ships yet; everything below depends on this.

### Phase 2 — Countries (US1)

List, form, detail, actions, routes, nav entry, i18n. The vertical slice that proves the pattern;
states and cities are then near-mechanical clones.

### Phase 3 — States and cities (US2)

Both levels, reusing Phase 2's shapes; cities add the two-level cascade and the local
country/state consistency check.

### Phase 4 — Consuming screens (US3)

Tenant-branch detail renders the three names read-only. Tenant-admin detail renders them; the
tenant-admin form gains the cascade and preserves untouched stored values.

### Phase 5 — Export (US4)

Wire the sync export into the three list screens with per-resource filenames and the empty-set
informational state.

### Phase 6 — Verification and documentation (done)

`npm run gen:types:check`, the full Vitest suite, `ng build`, backend `php artisan test` for the
touched modules, `./vendor/bin/pint --test`, browser verification in light/dark/LTR/RTL at mobile
and desktop, `admin-dashboard-frontend-documentation/features/area.md` (renamed from `geo-areas.md`, links updated), and a
`frontend-implementation-plan.md` §14 note for the two recorded deviations.

## Key design decisions

- **Three services over one base.** Countries/states/cities differ only in path and filter
  whitelist, so `GeoApiService` owns paging, the dropdown feed and the synchronous export, and each
  subclass is ~30 lines: a `resourcePath` and a `filterParams()`. `GeoResourceService` dispatches by
  level so the shared screens talk to one object instead of injecting three and switching in every
  method.
- **The cascade is a feature component, imported across features.** It is composed from three
  `EntitySelectComponent`s so the Tagus look and the a11y wiring come for free, but it depends on
  this feature's services and cache, so `shared/` would have inverted the dependency. Tenant admins
  consume it today; vendor and user addresses will.
- **The cascade clears children only on a _dirty_ parent.** A programmatic `reset()` — the edit
  screen seeding a stored record — leaves controls pristine, and clearing there would wipe the
  values being loaded before the operator ever saw them. A pick through the picker marks the
  control dirty, which is exactly the case that must cascade.
- **Cache lives in one service.** `GeoLookupService` owns every `shareReplay(1)` entry, keyed
  `"{level}:{parentId ?? 'all'}:{locale}"`, and exposes `invalidate(level)` which also clears every
  level beneath. The API services stay stateless; `geo-actions` calls `invalidate` after every
  mutation, which is also what covers the cascade delete.
- **Toggle never guesses.** Disable, call, refetch. The response is message-only.
- **Delete counts are best-effort.** Two `per_page=1` list calls read `pagination.total`; a failure
  degrades the dialog to the cascade warning without numbers rather than blocking it.
- **Sync export is generic.** `mode="sync"` on the existing button, with blob-JSON parsing, so the
  ten other synchronous exports inherit it.

## Risks

| Risk                                                                        | Mitigation                                                                                                                                     |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Adding eager loads to the branch index could slow a large page              | Three `belongsTo` loads on an already-loaded 1:1 address; measured against the existing `address.translations` load, which is strictly heavier |
| B2/B3 tighten validation and could reject payloads that used to pass        | Both only bite on genuinely inconsistent data; backend tests assert the previously-valid cases still pass                                      |
| The dropdown feed's `created_at desc` ordering looks arbitrary to operators | Server-side `search` is the primary affordance; options are sorted by localized name client-side within the fetched page                       |
| Renaming the feature doc breaks inbound links                               | The two referencing files are updated in the same change and grepped afterwards                                                                |
