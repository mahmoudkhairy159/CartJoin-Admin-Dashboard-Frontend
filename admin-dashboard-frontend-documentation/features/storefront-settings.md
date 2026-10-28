# Storefront Settings — Support (read-only, tenant-scoped)

The platform admin can **view** any tenant's storefront configuration — one GET, `?tenant_id=`
required. Editing is tenant-app work; there is no PUT on this guard. Verified against source
2026-09-04.

## Backend contract (verified against source)

`Modules/Storefront/routes/admin-api.php` — a single route; permission in the controller
constructor applied to all methods:

| Verb | Path                                               | Permission                 |
| ---- | -------------------------------------------------- | -------------------------- |
| GET  | `/api/admin/v1/storefront/settings?tenant_id={id}` | `storefront.settings.show` |

ACL: single key `storefront.settings.show`. The tenant-side surface (GET+PUT settings, home-config
GET+PUT) is out of scope for this dashboard.

## Behaviour — the quirks that shape the screen

- **`tenant_id` is a required query param** (`?tenant_id=`, snake_case): missing or `<= 0` →
  **422** (`StorefrontSettingsController.php:42-47`). The screen cannot render anything before a
  tenant is selected — make `<app-tenant-select>` the entry point, not a filter.
- **An unknown tenant never 404s**: `StorefrontSettingsService::get()` **upserts a default row**
  for any positive tenant id (`:27-36`). A typo'd id yields a freshly created row of defaults
  with 200. This is the sanctioned cross-tenant exception, but it means the screen cannot
  distinguish "tenant has custom settings" from "we just created defaults by asking". Mitigate:
  only offer tenants from `/tenants/list-dropdown`, and treat `updated_at ≈ request time` as the
  tell for a just-upserted row.
- Any service exception → **500** envelope. No pagination, no filters (the module's
  `StorefrontSettingsFilter` is dead here), no sort.

## Response shape

`StorefrontSettingsResource` — `tenant_id` is **deliberately omitted**:

```jsonc
{
  "announcement_bar_enabled": true,   // bools are real bools
  "announcement_bar_text": "…", "announcement_bar_url": "…",
  "maintenance_mode": false, "maintenance_message": null,
  "cookie_consent_enabled": true,
  "footer_copyright_text": "…",
  "social_links": [ … ],              // array cast — untyped, render generically
  "custom_css": "…",                  // NEVER render/execute — display as inert text only
  "favicon_url": "…", "logo_url": "…", "og_default_image_url": "…",
  "home_config": { … },               // array cast — tenant storefront layout JSON
  "updated_at": "2026-09-04T…"
}
```

No enums, no money, no labels.

## Constraints

1. **`custom_css` is tenant-authored CSS.** This screen is read-only, but even as display text it
   must never be injected into the page (no style binding, no preview-by-injection). Same
   discipline as the XSS rules in plan §4.3.
2. Read-only: no save button, no form state, no `unsavedChangesGuard` — a viewer, not an editor.
3. `home_config` shape is tenant-storefront territory — render as collapsible JSON, don't build a
   typed editor for it here.
4. `documentation/modules/storefront.md` documents no admin routes at all (and lists
   `StorefrontPage`/`StorefrontMenu` tables that don't exist); this file is the authoritative
   record of the implemented oversight surface.

## Implementation

Implemented as a **tenant-selected, read-only viewer**. One route, one endpoint, one GET.

### Files

| File                                                                                             | Role                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/domain/models/storefront-settings.model.ts`                                             | Typed key-for-key off `StorefrontSettingsResource:21-36`. Three real `boolean`s (not `0\|1`), `social_links`/`home_config` as `unknown`, no `tenant_id`.    |
| `src/app/features/storefront-settings/storefront-settings.permissions.ts`                        | `{ show: 'storefront.settings.show' } as const satisfies Record<string, PermissionKey>` — the generated key, never a hand-written literal.                  |
| `src/app/features/storefront-settings/storefront-settings.routes.ts`                             | One lazy route, `canMatch: [permissionGuard]`, `data: { permission, title, breadcrumb }`. No `:id` route — the tenant is a query param, not a path segment. |
| `src/app/features/storefront-settings/services/storefront-settings-api.service.ts`               | `show(tenantId)` → `GET storefront/settings?tenant_id=`. Not a `CrudApiService`: there is nothing to inherit.                                               |
| `src/app/features/storefront-settings/services/storefront-settings-api.service.spec.ts`          | 11 specs.                                                                                                                                                   |
| `src/app/features/storefront-settings/pages/storefront-settings-view.ts`                         | Pure helpers: `safeAssetUrl()`, `looksJustUpserted()`, `parseTenantQueryParam()`.                                                                           |
| `src/app/features/storefront-settings/pages/storefront-settings-viewer/*.{ts,html,scss,spec.ts}` | The screen. 27 specs.                                                                                                                                       |
| `admin-dashboard-frontend-documentation/.i18n-fragments/storefront-settings.json`                | `en`/`ar` fragment incl. `nav.storefrontSettings`. **Not yet merged** into `public/i18n/*.json`.                                                            |

### Wiring left to the orchestrator

`src/app/app.routes.ts` and `src/app/layout/navigation/nav.config.ts` were deliberately **not**
edited. The exact blocks to paste are in the hand-off report: the route belongs in the operations
group beside `search-query-log`, the nav item in the same section with icon `ri-store-2-line`.
Run `node scripts/merge-i18n-fragments.mjs` to land the copy.

### Tagus references

Composed from Tagus primitives; no screen under `/tagus/src/app/` is a 1:1 match for a
tenant-selected settings viewer.

- Shell — `app-entity-card` (`mat-card.tagus-card` plus the header/actions row), the existing port
  of Tagus's recent-orders / products-customers card header.
- Definition rows — the shared `.tagus-dl` recipe from the Tagus profile _personal information_
  card (`/tagus/src/app/pages/profile`).
- Picker — `app-entity-select` inside the Tagus `.tagus-form-group without-icon` wrapper.
- States — `app-empty-state` / `app-error-state` / `app-loading-block`, all built on the Tagus
  blank-page composition.
- JSON — the existing shared `app-json-viewer` (Tagus caret plus `.tagus-dl` rows).
- Colours, radii, shadows and the reduced-motion rule come from `src/styles/_tokens.scss` and
  `src/styles/_motion.scss`. No new palette, no second type scale.

### Behaviour

- **The picker is the entry point.** `status` starts at `no-tenant` and **no request is issued**
  until `app-entity-select` emits a `selectedOptionChange` carrying a real `DropdownOption`.
- **The param is `tenant_id`, snake_case** — asserted directly in the service spec, including
  negative assertions that `tenantId` is absent and that `tenant_id` is the _only_ param.
- **URL round-trip.** The selection is mirrored to `?tenant=` with `replaceUrl: true`. On load the
  id is written into the picker as a _proposal_; the fetch fires only once the picker has resolved
  it against `/tenants/list-dropdown`.
- **Errors.** 422 renders an inline message beside the picker and returns the screen to
  `no-tenant`, never a crash. 403 renders the error state; the global error interceptor toasts it
  and never signs the operator out. 500 renders the error state with retry. **404 does not occur
  here** — the path carries no id, and an unknown tenant id upserts rather than 404s, so there is
  no `not-found` state at all.

### Backend contract risk — the unknown-tenant upsert

**Reading this screen can write to the database.**

`StorefrontSettingsService::get()` (`App/Services/StorefrontSettingsService.php:27-36`) falls
through to `StorefrontSettingsRepository::createForTenant()` (`:40-47`) whenever a tenant has no
`storefront_settings` row. The controller's only guard is `tenant_id <= 0`
(`StorefrontSettingsController.php:42-48`). So **any positive integer** the database will accept
returns `200` with a freshly **created** row of defaults instead of `404`. A typo in a shared link
is a write.

Consequences an operator must understand:

1. A 200 does **not** mean "this tenant has configured a storefront". It may mean "there was
   nothing, so the platform just made something".
2. `tenant_id` carries a foreign key to `tenants.id`, so a genuinely nonexistent id fails at the
   database rather than succeeding quietly — but any id that _is_ a real row, including one the
   operator never meant to touch, gets a settings row created for it.

Frontend mitigations, all structural rather than advisory:

- No free-text tenant id input exists anywhere on the screen.
- A `?tenant=` id from a URL is never trusted. It is resolved against the tenant dropdown first
  and the request fires only on a match; an unmatched id renders "that link's tenant is not in
  your list" and issues **nothing**. Covered by a spec.
- Repeat emissions of the already-loaded tenant do not refetch, so the endpoint cannot be re-hit
  (and cannot re-upsert) on a re-render.
- When `updated_at` lands within 60 s of the request, a subtle hint says the row _may_ be a
  default the platform just created. It is labelled as a possibility, never a fact — a tenant that
  saved its settings a moment ago trips the same window, and the response carries no `created_at`
  to distinguish the two.

**Recommended backend change (open question):** `get()` should not create on the read path for the
admin guard — either return `404` for a tenant with no row, or add a `created_at` / `is_default`
marker to `StorefrontSettingsResource` so the client can tell the two cases apart honestly.

### Security decisions

- **`custom_css` is inert text only.** Rendered with plain interpolation inside
  `<pre dir="ltr">`. Never `[style]`, never `[innerHTML]`, never a `<style>` element, never an
  iframe, and there is no storefront preview of any kind. A spec feeds a hostile fixture
  (`</pre><style>…`, `<img onerror=…>`, `url("javascript:…")`) and asserts the payload stays text
  content with no child elements and no `<style>` anywhere on the page.
- **Asset URLs are allow-listed before binding.** `safeAssetUrl()` accepts only absolute
  `http:`/`https:` or a same-origin root-relative path; `javascript:`, `data:`, `vbscript:` and
  protocol-relative `//host` all return `null`, which renders the unavailable-image fallback. The
  raw value is still shown, as inert LTR-isolated `<bdi>` text, so an operator can see what the
  tenant stored. Safe URLs additionally get `a[rel="noopener noreferrer"][target="_blank"]`. A
  broken image (`(error)`) swaps to the same fallback.
- Every free-text field renders in `<bdi dir="auto">` with interpolation — no `innerHTML` anywhere
  in the template.

### Intentionally unsupported

No save/update, no edit form, no `unsavedChangesGuard`, no home-config editor, no `social_links`
editor, no storefront preview, no export, no import, no detail route, no list, no delete, no
sort/filter/paging. None of these have an endpoint on the `admin-api` guard;
`StorefrontSettingsFilter` exists in the module but is unreachable from this route. A spec asserts
the absence of `<form>`, `button[type=submit]`, `mat-slide-toggle`, `<textarea>`, `<iframe>` and
`app-settings-form`, and that the tenant picker's input is the only `<input>` on the page.

### Tests

`npx ng test --filter "StorefrontSettings"` — verbatim:

```
 Test Files  2 passed | 304 skipped (306)
      Tests  38 passed | 2554 skipped (2592)
   Start at  21:04:37
   Duration  39.97s
```

`node scripts/merge-i18n-fragments.mjs --check` — verbatim:

```
Fragments: storefront-settings.json
Keys added/changed — en: 43, ar: 43

--check: nothing written.
```

Note for future runs: `--filter` on this builder is a **test-name** pattern, not a file glob.
`--filter storefront` (lowercase) matches unrelated tests in other suites, and a glob such as
`--filter "**/storefront-settings/**"` throws `Invalid regular expression`.

Coverage — service: exact path and verb, `tenant_id` snake_case carrying the selected id,
`tenantId` absent, no `X-Tenant-ID`, no request at all for `null`/`undefined`/`0`/`-1`/`1.5`/`NaN`,
422/403/500 mapped to `ApiError` through the real error interceptor (403 toasted, session kept),
and a prototype-surface assertion that `show` is the only member. Component: nothing fetched
before selection, exactly one fetch on selection with the right id, no refetch on re-emission,
refetch for a different tenant, tenant named from the dropdown pick rather than the payload, no
editor controls, hostile `custom_css` stays inert, `javascript:` / `data:` / protocol-relative
asset URLs never bound to `src` or `href`, safe URL renders image plus link, broken image falls
back, both JSON blobs render through the shared viewer, the 422 / 500 / 403 branches, retry,
`?tenant=` resolved vs. unresolved vs. malformed, and the upsert hint on and off.

### Visual verification — honest status

**No dev server was run** (project rule: never run build or serve commands unbidden), so nothing
below was observed in a browser.

- Light/dark, LTR/RTL, mobile and desktop were reviewed **at code level only**: every colour is an
  existing `_tokens.scss` variable that already carries a dark-theme value; layout uses logical
  properties (`margin-inline`, `padding-block`, `border-inline-start`, `text-align: start`)
  throughout, so RTL mirrors without a direction-specific override; the asset grid collapses to a
  single column and the picker drops its `max-width` below 768 px.
- `prefers-reduced-motion` is honoured — the single transition (asset-link colour) is disabled,
  and the shared `_motion.scss` reduced-motion block covers the route-entry animation.
- The reused shared components (`app-entity-card`, `app-entity-select`, `app-json-viewer`,
  `app-empty-state`, `app-error-state`, `app-loading-block`, `app-entity-link`) were already
  verified in their own features; nothing here restyles them.
- **Not verified:** rendered contrast of `.storefront-settings__flag.is-warning` in dark mode,
  actual RTL mirroring, keyboard traversal of the asset grid, and touch target sizes. These need a
  running application.

### Other limitations

1. **Dropdown reach.** URL-id verification is only as good as `/tenants/list-dropdown`, which the
   picker reads at `per_page: 100` and widens once (capped at 1000) when the id is missing. A
   platform with more tenants than that cannot restore a `?tenant=` link for a tenant outside the
   widened page; the operator must search for it in the picker instead, which does verify
   server-side.
2. **`updated_at` renders as the raw ISO string**, not localised. The resource emits
   `toIso8601String()` and the screen shows exactly that; the shared local-date-time pipe was left
   out deliberately so the timestamp the upsert hint reasons about and the timestamp on screen are
   the same value.
3. **`social_links` / `home_config` keys are humanized, not translated.** The shared JSON viewer is
   schema-free by design and these blobs have no Resource to name their keys.
4. **No relationship tabs.** This is not a record detail page: the response has no id, no
   `tenant_id`, and no related admin list supports a "storefront settings" parent filter. The only
   navigation offered is an `app-entity-link` from the selected tenant's name to its detail route.
