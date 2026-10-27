# SEO Oversight — Support

## Scope

Platform-admin **read-only cross-tenant oversight** of two tenant-owned SEO artefacts: **URL
redirects** (`seo_redirects`) and **meta overrides** (`seo_meta_overrides`). **3 requests total** —
redirects index + show, meta index (`frontend-implementation-plan.md:984`).

The surface is **read-only, explicitly and by design**, on three independent statements in the
code: the route file header — "Platform-admin read-only cross-tenant oversight … Mutations are the
tenant's responsibility; the admin surface only reads" (`Modules/Seo/routes/admin-api.php:9-14`);
the controller docblock — "Platform-admin read-only cross-tenant oversight. No mutations — the
tenant owns writes" (`Modules/Seo/App/Http/Controllers/Admin/SeoController.php:17-20`); and the
ACL config, which declares only two `*.show` keys (`Modules/Seo/config/acl.php:7-16`).

**Do not build:** a create/edit redirect form, a delete button, a toggle-active control, a meta
editor, a sitemap-regenerate button, a robots.txt editor, or an SEO-settings screen. All of those
exist — on the **`tenant-api` guard** (`Modules/Seo/routes/tenant-api.php`, with
`Tenant/SeoRedirectController`, `Tenant/SeoMetaController`, `Tenant/SeoSettingsController`,
`Tenant/SitemapController` and four `Requests/Tenant/**` FormRequests) — which is a **separate
application** and out of scope (§3.5, `frontend-implementation-plan.md:283-292`).

Note the asymmetry that trips people up: **meta has an index but no show; redirects has both.**
There is no `GET /seo/meta/{id}`.

Cross-tenant surface per §5: `?tenantId=` is a legitimate list filter
(`frontend-implementation-plan.md:439-441`), every row needs an owning-tenant column
(`frontend-implementation-plan.md:456-458`) — see Constraint 5 — and **`X-Tenant-ID` is never
sent** (`frontend-implementation-plan.md:442`).

Build phase: **Phase 8** — Layer 4 (`Seo`) (`frontend-implementation-plan.md:1029`,
`:1142-1154`, which names "SEO redirects and meta" explicitly at `:1150`).

Source: `Modules/Seo/routes/admin-api.php`,
`Modules/Seo/App/Http/Controllers/Admin/SeoController.php`,
`Modules/Seo/App/Http/Resources/Admin/Seo/{SeoRedirectResource,SeoRedirectCollection,SeoMetaResource}.php`,
`Modules/Seo/App/Services/SeoService.php`,
`Modules/Seo/App/Repositories/{SeoRedirectRepository,SeoMetaOverrideRepository}.php`,
`Modules/Seo/App/Models/{SeoRedirect,SeoMetaOverride}.php`,
`Modules/Seo/App/Enums/{SeoRedirectType,SeoEntityType}.php`,
`Modules/Seo/App/Filters/{SeoRedirectFilter,SeoMetaOverrideFilter}.php`,
`Modules/Seo/config/acl.php`, `Modules/Seo/Database/migrations/*`,
`Modules/Seo/lang/{en,ar}/app.php`, `app/Traits/ApiResponseTrait.php`, `bootstrap/app.php`.

## Endpoints

Base: `/api/admin/v1` · Guard: `admin-api` (JWT bearer) · Route source of truth:
`Modules/Seo/routes/admin-api.php:17-21` (three routes, whole file is 21 lines).

| Operation           | Method | Path                        | Permission middleware | Frontend method         |
| ------------------- | ------ | --------------------------- | --------------------- | ----------------------- |
| List redirects      | `GET`  | `/seo/redirects`            | `seo.redirects.show`  | `redirects.list(query)` |
| Show redirect       | `GET`  | `/seo/redirects/{redirect}` | `seo.redirects.show`  | `redirects.show(id)`    |
| List meta overrides | `GET`  | `/seo/meta`                 | `seo.meta.show`       | `meta.list(query)`      |

Middleware is applied in the controller constructor, not the route file
(`SeoController.php:30-32`) — the route file says so explicitly (`admin-api.php:12`).

**Permission keys are three-segment**, not the usual two: `seo.redirects.show` and `seo.meta.show`
(`Modules/Seo/config/acl.php:13-14`). §4.2 warns about exactly this — "**Never parse permission
keys — treat them as opaque strings** from the generated union"
(`frontend-implementation-plan.md:369-373`). Do not derive `seo.redirects.show` by concatenating a
resource name with `.show` in a helper.

**Endpoints that do NOT exist on this guard:** no `POST`/`PUT`/`PATCH`/`DELETE` of any kind
(verified — the file declares only three `Route::get`); no `GET /seo/meta/{id}`; no
`/seo/settings`; no `/seo/sitemap` or `/sitemap/regenerate`; no `/robots`; no `/export`; no
`/list-dropdown`; no `/toggle-is-active`. `Modules/Seo/routes/vendor-api.php` and the public
`user-api`/sitemap routes are other surfaces entirely.

`SeoController` is a **plain `Illuminate\Routing\Controller` using `ApiResponseTrait` directly**
(`SeoController.php:21-23`) — it does **not** extend `BaseController`. That is the root cause of
Constraints 1, 2 and 4: none of the `BaseController` conveniences (the `pagination` envelope, the
`handleNotFoundException` mapping, the sort whitelist) apply here.

## Screens

Sidebar group **Support → SEO** (`frontend-implementation-plan.md:280-282`), two entries. Each
entry hidden when its own key is missing; group hidden when neither is permitted.

| Route                | Screen | Route permission     | Other guards |
| -------------------- | ------ | -------------------- | ------------ |
| `/seo/redirects`     | List   | `seo.redirects.show` | —            |
| `/seo/redirects/:id` | Detail | `seo.redirects.show` | —            |
| `/seo/meta`          | List   | `seo.meta.show`      | —            |

**No `create`, no `:id/edit`, no `unsavedChangesGuard`** — this feature has no write path at all,
so it deviates from the standard four-route shape in §7
(`frontend-implementation-plan.md:657-664`). **No `/seo/meta/:id` route either** — the meta screen
is a list only; if a detail view is wanted, expand the row in place using the data already in the
list payload (the list resource carries every field the API exposes — Constraint 6).

Both lists carry the **"All tenants" badge** and an `<app-tenant-select>` bound to `?tenantId=`,
persisted in the URL query (§5.2, `frontend-implementation-plan.md:446-458`).

## Models

- **`SeoRedirect`** — `type` is `SeoRedirectType`, an int-backed enum whose values are the **HTTP
  status codes themselves: `301` (MOVED_PERMANENTLY) and `302` (FOUND)**
  (`Modules/Seo/App/Enums/SeoRedirectType.php:15-18`). This is a documented, deliberate exception
  to the project's "first enum value is 1" convention (`SeoRedirectType.php:8-14`) and stored as
  `unsignedSmallInteger` default `301`
  (`2026_06_20_180000_create_seo_redirects_table.php:20`). **Do not assume a 1-based enum here** —
  a generated `SeoRedirectType` union is `301 | 302`, and any generic "enum value − 1 = index"
  helper will break.
- **`SeoMetaOverride`** — `entity_type` is `SeoEntityType` (1 product / 2 category / 3 page /
  4 brand, `Modules/Seo/App/Enums/SeoEntityType.php:17-22`), persisted as `unsignedTinyInteger`
  (`2026_06_20_180100_create_seo_meta_overrides_table.php:31`). **But the API does not serialise
  the int** — see Constraint 3.
- Booleans are `0|1` tinyints in the DB (`seo_redirects.is_active`,
  `seo_meta_overrides.noindex`) but both are **cast to real JSON booleans by the resources** —
  see Constraint 6. This differs from every other feature documented so far, where `is_active`
  arrives as `0|1` (`frontend-implementation-plan.md:554`).

No write payload types exist for this surface.

## Payload and Response Shapes

### `GET /seo/redirects` — standard paginated envelope

Goes through `SeoRedirectCollection`, which emits the project's `pagination` key
(`SeoRedirectCollection.php:11-24`), so the C1 shape holds
(`frontend-implementation-plan.md:465-472`):

```jsonc
{
  "success": true,
  "statusCode": 200,
  "message": "Redirects retrieved.", // from seo::app.redirects.list-retrieved
  "data": {
    "data": [/* SeoRedirectResource */],
    "pagination": {
      "total": 42,
      "per_page": 15,
      "current_page": 1,
      "last_page": 3,
      "from": 1,
      "to": 15,
    },
  },
}
```

Row (`SeoRedirectResource.php:17-28`):

```jsonc
{
  "id": 17,
  "tenant_id": 3, // int; no nested tenant object — Constraint 5
  "from_path": "/old-shoes",
  "to_path": "/shoes",
  "type": 301, // SeoRedirectType — the HTTP code itself
  "type_label": "Moved Permanently (301)",
  "is_active": true, // real boolean, cast in the resource
  "hit_count": 128, // int; how many times the redirect fired
  "created_at": "2026-07-01T09:00:00.000000Z",
  "updated_at": "2026-07-04T11:00:00.000000Z",
}
```

`GET /seo/redirects/{redirect}` returns the **same** `SeoRedirectResource` under `data`, with
message `"Redirect retrieved."` (`SeoController.php:48-60`). There is no detail-only field.

`hit_count` is the one genuinely useful oversight signal on this screen — it is the only evidence
of whether a redirect is live traffic or dead config. Surface it as a sortable-looking column but
see Constraint 4: it is **not actually sortable**.

### `GET /seo/meta` — non-standard envelope, verify before wiring

**This response does not go through a `ResourceCollection`.** The controller returns
`SeoMetaResource::collection($paginator)` nested inside `successResponse()`
(`SeoController.php:69-72`), where every other list on this platform passes a `…Collection` class
(compare `SeoController.php:42-45` two methods above, which does it correctly). Reading the code,
the consequence is that Laravel's paginator metadata is **not** attached — a nested
`AnonymousResourceCollection` serialises through `toArray()` (the plain item array), and the
pagination wrapper is only added by Laravel's `PaginatedResourceResponse` when a resource
collection is _returned as the response_, which it is not here. The expected body is therefore:

```jsonc
{
  "success": true,
  "statusCode": 200,
  "message": "SEO meta list retrieved.",
  "data": [/* SeoMetaResource, …, one page's worth — NO pagination object */],
}
```

**This breaks the shared `ApiClient.toPaginated()` normalizer.** That helper does
`d.data ?? d.items ?? []` (`frontend-implementation-plan.md:510-514`) — against a bare array both
lookups are `undefined`, so it would return **`items: []` and an `undefined` pagination**, i.e. an
apparently-empty list with no error. Handling, in order of preference:

1. **Raise it with the backend** — the one-line fix is a `SeoMetaCollection` mirroring
   `SeoRedirectCollection`. This is the recommended path; it is a genuine contract bug, not a
   frontend styling choice.
2. Until then, **verify the live shape empirically** (hit the endpoint with a token and read the
   raw body) rather than trusting either this document or the plan's C1 section, and give the meta
   list its own bypass method on the API service that reads `data` as an array and synthesises a
   client-side pagination object. Do **not** silently paper over it inside the shared normalizer —
   that would hide the same bug on any future endpoint that makes the same mistake.

Backend still paginates internally (`SeoMetaOverrideRepository::listGlobal()` calls
`->paginate($perPage)`, `SeoMetaOverrideRepository.php:94-99`), so `?page=2` **does** return the
second page — you just cannot see `last_page`/`total` to build a pager. Plan for an
infinite-scroll / "load more" affordance rather than a numbered pager on this screen until the
backend is fixed.

Row (`SeoMetaResource.php:13-25`):

```jsonc
{
  "id": 5,
  "tenant_id": 3,
  "entity_type": "product", // STRING slug, not the int — Constraint 3
  "entity_type_label": "Product",
  "entity_id": 91, // id in the target module; not resolvable from here
  "title": "Blue Running Shoe",
  "description": "…",
  "canonical_url": "https://…",
  "noindex": false, // real boolean, cast in the resource
  "created_at": "…",
  "updated_at": "…",
}
```

**Fields present in the table but NOT exposed by the admin resource:** `keywords` and `og_image`
(both in `$fillable`, `SeoMetaOverride.php:35-36`, and in the migration
`2026_06_20_180100_…:38,39`), plus the model's appended `og_image_url` accessor
(`SeoMetaOverride.php:44,51-54`). The admin cannot see the OG image or the keyword list. See
Constraint 6.

### List query

Both lists accept `page`, `per_page` (**default 15** on this controller —
`SeoController.php:39,66` — unlike the `BaseController` default of 10 used elsewhere), plus
filters. Filters are **not whitelisted by the controller** — it passes `$request->query()`
wholesale into the service (`SeoController.php:37-40`, `:64-67`), which hands it to
`Model::filter($filters)` (`SeoRedirectRepository.php:83`,
`SeoMetaOverrideRepository.php:96`). So the effective filter set **is exactly the Filter class**,
with no possibility of a whitelisted-but-unimplemented key:

| List      | Working filters                                                                                                 | Filter class                                  |
| --------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Redirects | `search` (matches `from_path` **or** `to_path`), `tenantId`, `type`, `isActive`, `dateRange`                    | `SeoRedirectFilter.php:11,19,24,29,34`        |
| Meta      | `search` (matches `title` **or** `canonical_url`), `tenantId`, `entityType`, `entityId`, `noindex`, `dateRange` | `SeoMetaOverrideFilter.php:11,19,24,29,34,39` |

`dateRange` must be a **two-element indexed array** (`whereBetween('created_at', $dates)` guarded
by `count($dates) === 2`, `SeoRedirectFilter.php:34-41`) — serialize as
`dateRange[0]=…&dateRange[1]=…`.

**No filter key is silently dead on this surface** — verified by reading both Filter classes in
full against the (absent) controller whitelist. The inverse risk applies instead: because there is
no whitelist, a **misspelled** param is accepted, ignored by `eloquentfilter`, returns 200, and
filters nothing. Send only keys from the table above.

Note the `entityType` filter takes the **int** (it compares against the raw
`entity_type` column, `SeoMetaOverrideFilter.php:24-27`) while the response serialises the
**slug string** — Constraint 3.

## Validation Rules

**None.** There are no admin FormRequests in this module — `Modules/Seo/App/Http/Requests/`
contains only `Tenant/` subfolders (`SeoMeta`, `SeoRedirect`, `SeoSettings`). Every one of the
three endpoints is a `GET` with no validated input, so **422 is unreachable on this entire
feature.** No reactive form, no `setErrors` mapping, no validation summary.

The module's `errors.*` language keys — `loop-detected`, `duplicate-from-path`,
`invalid-redirect-type` (`Modules/Seo/lang/en/app.php:68-74`) — belong to the tenant write path
and will never appear on this surface.

## Verified Contract Constraints

1. **`SeoController` does not extend `BaseController`.** It extends
   `Illuminate\Routing\Controller` and pulls in `ApiResponseTrait` directly
   (`SeoController.php:21-23`). Everything the rest of this dashboard can assume from
   `BaseController` — the paginated envelope helper, the not-found mapper, the sort whitelist, the
   `indexFilters` guard, the `per_page` default of 10 — is **absent here and re-implemented (or
   not) by hand**. Treat this feature as its own contract island; do not copy assumptions from
   `admins.md`/`brands.md`.

2. **`GET /seo/redirects/{id}` 404s with Laravel's raw error body, not the project envelope.**
   The controller calls `abort(404, __('seo::app.errors.not-found'))`
   (`SeoController.php:52-54`) instead of `errorResponse(...)`. `bootstrap/app.php`'s
   `withExceptions()` block registers renderers for `TenantNotResolvable|TenantContextMissing`,
   `AuthenticationException`, `RouteNotFoundException` and `WalletException` only
   (`bootstrap/app.php:87-157`) — **there is no renderer for `NotFoundHttpException`**. So the
   body is Laravel's default `{"message": "SEO resource not found."}` with HTTP 404 and **no
   `success`, no `statusCode`, no `errors` key**. An error interceptor that reads `body.statusCode`
   or `body.success` to classify the failure will mis-handle this one. Classify on the **HTTP
   status**, not the body, and fall back to `body.message` when `body.statusCode` is missing.
   This is worth fixing backend-side (`errorResponse([], __('seo::app.errors.not-found'), 404)`)
   for envelope consistency.

3. **`entity_type` is serialised as a lower-case string slug, but filtered as an int.** The
   resource emits `$this->entity_type?->slug()` — `"product"|"category"|"page"|"brand"`
   (`SeoMetaResource.php:16`, slugs at `SeoEntityType.php:38-46`), while
   `SeoMetaOverrideFilter::entityType()` does `where('entity_type', $type)` against the raw
   `unsignedTinyInteger` column (`SeoMetaOverrideFilter.php:24-27`,
   `2026_06_20_180100_…:31`). **Read one representation, write the other.** The frontend must keep
   a bidirectional map — `1↔'product'`, `2↔'category'`, `3↔'page'`, `4↔'brand'`
   (`SeoEntityType.php:19-22,40-45`) — send the int in `?entityType=`, and match the response's
   string when rendering the chip. C3's "generated per enum with its real backing type"
   (`frontend-implementation-plan.md:552-553`) is not sufficient here; the generated
   `SeoEntityType` int union does not describe the read shape. Add an explicit
   `SeoEntityTypeSlug` string union alongside it and a converter, and unit-test the round trip.
   Passing the slug string to `?entityType=` returns **zero rows silently** (a string compared to a
   tinyint column), not a 422 — a filter that looks broken rather than misconfigured.

4. **Neither list supports sorting at all — order is hard-coded newest-first.** Both repositories
   call `->latest()` before `->paginate()` (`SeoRedirectRepository.php:83-85`,
   `SeoMetaOverrideRepository.php:96-98`), i.e. `ORDER BY created_at DESC`, and the controller
   never reads `sortBy`/`sortDirection` (`SeoController.php:35-73` — the only query params it
   touches are the whole `query()` bag for filters and `per_page`). Because it does not extend
   `BaseController`, the `indexSortBy()`/`indexSortDirection()` machinery
   (`BaseController.php:86-111`) is not in play either. **Render column headers as non-sortable.**
   In particular, "sort by `hit_count` descending" — the single most useful oversight query on the
   redirects screen — **is not available**; the only way to find the highest-traffic redirects is
   to page through everything. Flagged as a backend gap.

5. **`tenant` is neither eager-loaded nor serialised — only `tenant_id`.** Both models declare a
   `tenant()` `belongsTo` (`SeoRedirect.php:46-49`, `SeoMetaOverride.php:56-59`), but neither
   repository's `listGlobal()`/`findGlobal()` passes a `with(['tenant'])`
   (`SeoRedirectRepository.php:81-94`, `SeoMetaOverrideRepository.php:94-99`) and neither resource
   emits a `tenant` object (`SeoRedirectResource.php:17-28`, `SeoMetaResource.php:13-25` — both
   stop at `tenant_id`). This is a **stronger form** of the repo-wide gap than in `cms-moderation`
   (where the relation is at least loaded and paid for): here it is not even queried. The
   `SeoRedirectResource` docblock claims the resource "includes `tenant_id` explicitly so the
   platform admin can see which tenant owns each redirect" (`SeoRedirectResource.php:9-12`) — an
   opaque integer is not a name. **Frontend workaround:** resolve names from the cached
   `GET /tenants/list-dropdown` map `<app-tenant-select>` already loads
   (`frontend-implementation-plan.md:449-450`, §6.7 `:626-628`) and render
   `tenantName(row.tenant_id) ?? '#' + row.tenant_id`. Raise the missing `with`+serialisation as a
   backend fix.

6. **Both resources cast booleans to real JSON booleans — this feature is the exception to the
   `0|1` rule.** `'is_active' => (bool) $this->is_active` (`SeoRedirectResource.php:24`) and
   `'noindex' => (bool) $this->noindex` (`SeoMetaResource.php:22`), even though the columns are
   `unsignedTinyInteger` (`2026_06_20_180000_…:22`, `2026_06_20_180100_…:41`) and neither model
   declares a `boolean` cast (`SeoRedirect.php:35-39`, `SeoMetaOverride.php:40-42`). §6.4 says
   "`is_active` etc. are `0 | 1` in payloads; convert at the DTO boundary"
   (`frontend-implementation-plan.md:554`) — **not true here.** Type the models as `boolean`, and
   do not run the shared `0|1 → boolean` DTO converter over these two fields (it would be
   harmless but misleading). Note the filters still expect the _filter_ value to coerce via
   `(bool)` (`SeoRedirectFilter.php:29-32`) — `isActive=0` and `isActive=false` both work; be aware
   that PHP `(bool) "0"` is `false` but `(bool) "false"` is **`true`**, so send `1`/`0`.
   The meta resource also **omits `keywords`, `og_image` and `og_image_url`** entirely
   (present at `SeoMetaOverride.php:35-36,44`) — there is no way to review an OG image from this
   guard.

7. **`SeoRedirect` uses `HasActiveScope`, but the scope no-ops for this guard.**
   `SeoRedirect.php:21` adds the global `ActiveScope`, which would otherwise force
   `where is_active = 1` on every query. `ActiveScope::apply()` returns early when
   `Auth::guard('admin-api')->check()` (`app/Scopes/ActiveScope.php:15-23`), so **the platform
   admin does see inactive redirects** and the `isActive` filter is meaningful in both directions.
   Verified because the opposite would have made the whole `isActive=0` filter dead — it is not.
   (`SeoMetaOverride` has no such trait and no `is_active` column.)

8. **Cross-tenant reads work because tenancy is never initialised on this guard, _and_ because
   these repository methods are hand-written to bypass it.** Both models use
   `BelongsToCurrentTenant` (`SeoRedirect.php:19`, `SeoMetaOverride.php:19`), whose stancl scope
   only binds when a tenant is initialised — which `admin-api` never does
   (`app/Models/Concerns/BelongsToCurrentTenant.php:9-13`). On top of that, the `*Global()`
   methods query the model statically with no tenant predicate at all
   (`SeoRedirectRepository.php:81-94`), and are named `Global` precisely to mark that
   ("Platform-admin single-redirect lookup (cross-tenant)", `SeoRedirectRepository.php:88-90`).
   `findGlobal()` uses `->first()` and returns `null` — hence the `abort(404)` in the controller
   rather than a `ModelNotFoundException` (Constraint 2).

9. **Gating is UX only.** Keys `seo.redirects.show` and `seo.meta.show`
   (`Modules/Seo/config/acl.php:13-14`), re-checked server-side per action
   (`SeoController.php:31-32`). A hidden nav item is not access control
   (`frontend-implementation-plan.md:377-379`).

## Error Handling

| Status | Where it occurs                                 | Rendering                                                                                                                                                                                                                     |
| ------ | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `404`  | unknown id on `GET /seo/redirects/{id}`         | **Raw Laravel body — `{"message": "SEO resource not found."}`, no envelope** (Constraint 2). Not-found state; classify on the HTTP status, never on `body.statusCode`. Never log out (`frontend-implementation-plan.md:422`). |
| `403`  | permission denied at the constructor middleware | Toast "You don't have permission"; route-level failure → `/forbidden`. Never ends the session.                                                                                                                                |
| `401`  | expired/invalid token                           | One refresh + replay, then `/auth/login?returnUrl=…` (§4.5). This one **does** come back enveloped — `bootstrap/app.php:101-113`.                                                                                             |
| `500`  | any unhandled exception in either index         | Neither index has a `try/catch` (`SeoController.php:35-46`, `:62-73`) — unlike `BaseController::handleIndex`, which wraps everything. Anything that throws surfaces as a raw 500. Error state + retry.                        |

**Never happens on this surface:** `422` (no FormRequest, no request body — see Validation Rules);
`429` (no throttle middleware in `Modules/Seo/routes/admin-api.php`); a redirect-loop or
duplicate-path domain error (tenant write path only); any success body carrying an entity after a
mutation (there are no mutations).

## Screen States

| Screen          | States                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Redirects list  | loading · error + retry · ready: table (owning tenant [Constraint 5], `from_path` → `to_path`, `type` chip 301/302, `is_active` chip, `hit_count`, `created_at`) with **non-sortable headers** (Constraint 4) · filters `search`/`tenantId`/`type`/`isActive`/`dateRange` · plain empty state — **no "create" CTA** · out-of-range page recovery                                                          |
| Redirect detail | loading · error + retry · not-found (raw-body 404, Constraint 2) · ready: read-only summary of the same nine fields — **no edit, no delete, no toggle** · a copy-to-clipboard on `from_path`/`to_path` is the only useful action                                                                                                                                                                          |
| Meta list       | loading · error + retry · ready: table (owning tenant, `entity_type` chip, `entity_id`, `title`, `canonical_url`, `noindex` chip, `updated_at`) · filters `search`/`tenantId`/`entityType` (**send the int**, Constraint 3)/`entityId`/`noindex`/`dateRange` · **no numbered pager until the envelope is fixed — use "load more"** (see Payload section) · empty · **no create CTA, no row detail route** |

Because the meta pagination metadata is missing, the meta list must also handle the
**"empty page beyond the end"** case explicitly: a `?page=99` request returns `data: []` with no
way to know `last_page`, so treat an empty page > 1 as "you have gone past the end" and offer a
"back to first page" action rather than an empty-state that implies there is no data at all.

## i18n and RTL

- All UI strings from `public/i18n/{en,ar}.json`. Server copy exists in both locales at
  `Modules/Seo/lang/{en,ar}/app.php` — `redirects.list-retrieved` / `redirects.retrieved` /
  `meta.list-retrieved` (`lang/en/app.php:28,29,43`; `lang/ar/app.php:28,29` and the `meta` block)
  and `errors.not-found` (`lang/en/app.php:69`). Reuse those en/ar pairs.
- **These enums' `label()` methods are properly localised** — `SeoRedirectType::label()` and
  `SeoEntityType::label()` call `__('seo::app…')` against real `en`/`ar` entries
  (`SeoRedirectType.php:20-26` → `lang/en/app.php:18-21`, `lang/ar/app.php:18-21`;
  `SeoEntityType.php:24-32` → `lang/en/app.php:11-16`, `lang/ar/app.php:11-16`). So `type_label`
  and `entity_type_label` respect the `Accept-Language` header the locale interceptor sends
  (§4.4, `frontend-implementation-plan.md:407`). Prefer the frontend's own dictionary for chip
  consistency and treat the `_label` fields as a fallback.
- Note the English redirect labels **embed the numeral** — "Moved Permanently (301)"
  (`lang/en/app.php:19`), and the Arabic does too — "نقل دائم (301)" (`lang/ar/app.php:19`). If the
  UI also renders a `301` badge next to the label, that will read as a duplicate; render either the
  label or the code, not both.
- **Paths and URLs must never be bidi-reordered.** `from_path`, `to_path` and `canonical_url` are
  LTR technical strings that will render scrambled inside an RTL paragraph. Wrap every one of them
  in a container with `dir="ltr"` and `unicode-bidi: isolate` (or use `<bdi>`), regardless of app
  locale — this is the single most likely visual bug on this feature in Arabic. The same applies
  to the `from → to` arrow: use a logical separator that flips correctly, not a hard-coded `→`
  glyph placed by physical position.
- `title`/`description`/`canonical_url` on meta rows are **tenant-authored free text in the
  tenant's own language** — they may be Arabic while the operator's UI is English. Isolate them the
  same way; do not assume the app locale describes the content locale.
- Layout uses logical CSS properties; verify light/dark, LTR/RTL and narrow-width per §15
  (`frontend-implementation-plan.md:1382`).

## Shared Building Blocks

- `data-table` (in **non-sortable** configuration — Constraint 4), `filter-bar`,
  `status-chip`/`enumLabel`, `not-found-state`, `<app-tenant-select>` for `?tenantId=` (§5.2).
- **New for this feature — a `path-cell` / `<bdi dir="ltr">` primitive** for rendering URL paths
  safely in RTL, with copy-to-clipboard. Reusable later by anything that shows slugs or URLs.
- **New — a `load-more-list` variant** of the table footer, needed only until the meta envelope is
  fixed (see Payload section). Do not build a numbered pager for `/seo/meta`.
- Not used: `entity-select`, `<app-translatable-input>` (neither model is translatable — no
  `Translatable` contract on `SeoRedirect` or `SeoMetaOverride`), file uploaders,
  `<app-export-button>`, `ConfirmDialog`, `unsavedChangesGuard` — nothing to bind them to.

## Verification

- `seo-api.service.spec.ts` should assert: exact paths and verbs for all three calls against
  `Modules/Seo/routes/admin-api.php:17-21`; `X-Tenant-ID` is never attached; `?entityType=` is sent
  as the **int** and the response's string slug is mapped back through the same table
  (round-trip test — Constraint 3); `dateRange` serialises as a two-element indexed array;
  `sortBy`/`sortDirection` are **never** sent (Constraint 4); `per_page` is sent explicitly;
  the meta list is parsed by its own bypass reader and **not** through the shared
  `toPaginated()` normalizer, with a fixture matching the real observed body.
- **Contract-shape spec (highest value here):** a fixture-driven test that fails loudly if
  `GET /seo/meta` ever starts returning a `pagination` object — that is the signal the backend fix
  landed and the bypass can be removed. Pair it with the reverse assertion today.
- Component specs should cover: **no create/edit/delete affordance is rendered on any of the three
  screens**; column headers are not clickable; `is_active`/`noindex` render from real booleans, not
  `0|1` (Constraint 6); the 404 on redirect-detail is classified from the HTTP status even though
  the body has no `statusCode` (Constraint 2); owning-tenant column resolves via the dropdown map
  and degrades to `#<id>` (Constraint 5); paths render LTR-isolated under an `ar` locale.

## Known Limitations and Open Questions

- **`GET /seo/meta` returns a non-standard, un-paginated envelope** (Payload section). This is the
  single most consequential finding on this feature and the recommended first backend fix: add a
  `SeoMetaCollection` mirroring `SeoRedirectCollection.php:11-24` and return it from
  `SeoController::metaIndex()`. Until then the meta screen cannot show a total or a page count.
  **Verify the live body before writing the parser** — this conclusion is read from the code, and
  no test in `Modules/Seo/Tests/` asserts the response shape (`SeoControllerTest.php` only checks
  route names and auth).
- **No sorting anywhere** (Constraint 4). `hit_count DESC` on redirects is the obvious oversight
  query and is not reachable. Adding `BaseController`-style sort support, or simply honouring a
  `sortBy` whitelist in `listGlobal()`, would make the redirects screen genuinely useful.
- **`abort(404)` bypasses the response envelope** (Constraint 2) — inconsistent with every other
  admin endpoint. One-line backend fix.
- **`tenant` never loaded or serialised** (Constraint 5) — worse than the CMS case, and the
  resource docblock's claim that `tenant_id` lets the admin "see which tenant owns each redirect"
  is optimistic.
- **`entity_type` read/write representation mismatch** (Constraint 3). Serialising the int
  alongside the slug (`'entity_type_value' => $this->entity_type?->value`) would remove the trap,
  or the filter could accept both.
- **No `GET /seo/meta/{id}`**, so a meta override cannot be deep-linked or refreshed individually.
  If a detail drawer is built it must be fed from the list row.
- **`keywords`, `og_image`/`og_image_url` are invisible to the platform admin** (Constraint 6) —
  yet OG images are exactly the kind of tenant-supplied asset an oversight surface would want to
  review. Worth asking product whether that omission is intentional.
- **No moderation capability at all.** Unlike `cms-moderation`, this surface cannot deactivate a
  redirect or force `noindex` on abusive meta — it can only look. If SEO abuse (e.g. a tenant
  canonicalising to a competitor, or a redirect pointing off-platform) is a real risk, there is
  currently **no platform lever**, and that is a product/backend gap rather than something the
  frontend can compensate for.
- **`SeoRedirectType`'s 301/302 values break the "enums start at 1" assumption** (Models section).
  Documented and deliberate on the backend side (`SeoRedirectType.php:8-14`), but any shared
  frontend enum helper written against the convention needs a carve-out.

## Implementation

Built in Phase 8 as a read-only, three-screen feature. Every claim in the sections above was
re-verified against the in-repo backend before a line was written; nothing below was taken from
this document alone.

### Files created

| File                                                              | Role                                                                                                                                                                        |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/domain/models/seo.model.ts`                              | `SeoRedirect` and `SeoMeta`, typed field-for-field from the two resources. Records the two boolean carve-outs and the fields the meta resource omits.                       |
| `src/app/features/seo/seo.permissions.ts`                         | `SEO_PERMISSIONS`, `as const satisfies Record<string, PermissionKey>`, from the generated union.                                                                            |
| `src/app/features/seo/seo.routes.ts`                              | Three lazy routes plus an `''` → `redirects` redirect; `canMatch: [permissionGuard]`, per-route `permission`/`title`/`breadcrumb`.                                          |
| `src/app/features/seo/models/seo-entity-type.map.ts`              | The `entity_type` read/write mismatch, isolated: `SeoEntityTypeSlug`, both lookup tables, `seoEntityTypeSlug()`, `seoEntityTypeValue()`, and the `?entityType=` URL parser. |
| `src/app/features/seo/models/seo-filters.model.ts`                | The two `FilterSpec`s, the empty `SEO_SORTABLE_COLUMNS`, and `SEO_PAGE_SIZE = 15`.                                                                                          |
| `src/app/features/seo/services/seo-query.util.ts`                 | The two list param builders. Neither can emit `sortBy`/`sortDirection`.                                                                                                     |
| `src/app/features/seo/services/seo-meta-page.adapter.ts`          | The `GET /seo/meta` envelope bypass, plus `SEO_META_UNKNOWN_TOTAL`, `seoMetaTotalIsKnown()`, `seoMetaHasMore()`.                                                            |
| `src/app/features/seo/services/seo-api.service.ts`                | `SeoApiService extends CrudApiService<SeoRedirect>` on `seo/redirects`; `listRedirects`, `showRedirect`, `listMeta`.                                                        |
| `src/app/features/seo/pages/seo-list-view.ts`                     | Column and filter builders, the redirect-type and entity-type label maps, and the entity-type option list valued by the int.                                                |
| `src/app/features/seo/pages/seo-redirect-list/**`                 | List screen (component, template, SCSS, spec).                                                                                                                              |
| `src/app/features/seo/pages/seo-redirect-detail/**`               | Detail screen (component, template, SCSS, spec).                                                                                                                            |
| `src/app/features/seo/pages/seo-meta-list/**`                     | Meta list screen (component, template, SCSS, spec).                                                                                                                         |
| `src/app/shared/components/path-cell/path-cell.component.ts`      | **New shared primitive** — `<bdi dir="ltr">` + `unicode-bidi: isolate`, optional copy-to-clipboard. Reusable by anything rendering a slug or URL.                           |
| `src/app/shared/components/path-cell/path-pair.component.ts`      | **New shared primitive** — the `from → to` pair whose order and arrow flip logically.                                                                                       |
| `admin-dashboard-frontend-documentation/.i18n-fragments/seo.json` | The `en`/`ar` fragment, including `nav.seo`, `nav.seoRedirects`, `nav.seoMeta`. Not merged into `public/i18n/*.json` by this change.                                        |

`src/app/app.routes.ts` and `src/app/layout/navigation/nav.config.ts` were **not** edited; the
blocks to add are reported to the integrator.

### How each contract trap was handled

- **301/302 are HTTP codes.** The generated `SeoRedirectType` union is used directly and the
  label map is keyed by the real value; `intEnumQueryValue(SeoRedirectTypeValues)` parses
  `?type=`. No ordinal arithmetic exists anywhere in the feature.
- **The label already contains the numeral.** Both screens render `type_label` (falling back to
  this app's dictionary) **alone** — never beside a `301` badge. Asserted by a spec that counts
  chips whose text is exactly `301`.
- **Nothing is sortable.** `sortableColumns` is never bound on either table, so every header stays
  a disabled `mat-sort-header`, and neither param builder can produce `sortBy`/`sortDirection`.
- **`entity_type`.** One module owns both directions; the filter sends the int, the chip matches
  the slug, and the round trip is unit-tested in both directions plus unknown handling.
- **`GET /seo/meta` has no pagination.** `ApiClient` was left untouched. The service requests
  `unknown` and hands the body to `adaptSeoMetaPage()`, which reports `total` as an explicit
  sentinel the screen never renders and `last_page = current_page + 1` only when a full page came
  back. The screen shows a prev/next step footer (`showPaginator` off), no count on the card, and a
  dedicated **"back to first page"** state for an empty page > 1. A dev-mode `console.warn` and a
  paired contract spec fire the day a real `pagination` block appears.
- **Raw-body 404.** No interceptor change was needed and none was made: `mapHttpError()` already
  reads `error.status` before `body['statusCode']` (`core/interceptors/error.interceptor.ts:93`)
  and already prefers `body['message']` (`:87-88`). Verified by reading the interceptor, then
  asserted end to end through the real interceptor in `seo-api.service.spec.ts`.
- **Real booleans.** `is_active` and `noindex` are typed `boolean` and converted to the chip's
  `1|0` polarity at the render boundary only. No shared `0|1` converter runs over them. Filter
  values are sent as `1`/`0`.
- **Tenant names.** Resolved through the cached `TenantLookup`, degrading to `#<id>`. No
  `X-Tenant-ID` is sent anywhere; asserted for both list calls.
- **Bidi.** Every path, canonical URL and slug renders through `app-path-cell`. Tenant names and
  tenant-authored `title` use `dir="auto"` instead, because those are natural-language content.

### Reusing `ListPageController` rather than forking it

Both lists use the shared controller unchanged, including the meta list. The controller owns the
URL round-trip, the filter spec, request cancellation and the retry path — none of which the
broken envelope touches. Subclassing was rejected because `load()` and the page signal are private
and typed to `Paginated<T>`; forking would have duplicated four behaviours to change one. Instead
only the page _shape_ is adapted, once, in `seo-meta-page.adapter.ts`, and the screen reads
`hasMore` / `hasTotal` / `isBeyondEnd` from that shape rather than from an invented total. Setting
`last_page` to `current_page` (or `+1`) also guarantees the controller's automatic out-of-range
recovery can never fire on a guess — the "past the end" case is handled explicitly and visibly.

### Tagus references ported

- List chrome: `app-entity-card` + `app-data-table` + `app-filter-bar`, the same composition as
  `tables/` and the existing cross-tenant oversight lists; toolbar pills from
  `/tagus/src/app/tables` and the app's `styles/_list-toolbar.scss` port.
- Detail chrome: `app-detail-page` + `app-detail-header` + the global `entity-detail__facts` fact
  list, matching the `/tagus/src/app/pages` profile/detail compositions.
- Chips: `app-status-chip`, i.e. Tagus's `.badge` / `.delivered` / `.outOfStock` treatments.
- The meta step footer and the `path-cell` copy button are **composed from Tagus primitives**
  (bordered pill button, `--heraBlueColor` focus ring, `.badge` sizing) rather than designed
  fresh — Tagus has no "load more" footer, because its demo tables are client-side.
- Motion from `styles/_motion.scss` tokens only; hover movement is limited to the two actionable
  elements (the row's path link and the copy button), and every transition is dropped under
  `prefers-reduced-motion`.

### Tests and verbatim results

Command: `npx ng test --filter "Seo"` — note that this builder's `--filter` matches test _names_,
not file paths, so a path glob silently matches nothing.

```
 Test Files  4 passed | 306 skipped (310)
      Tests  49 passed | 2585 skipped (2634)
   Start at  21:11:36
   Duration  27.84s
```

Covered:

- `seo-api.service.spec.ts` (18) — exact paths and verbs for all three endpoints; no
  `X-Tenant-ID`; the full legal filter set for each list; `isActive` as `1`/`0`; `dateRange` as an
  indexed two-element array; `sortBy`/`sortDirection` never sent; `per_page` explicit;
  `entityType` sent as the int with a full slug/int round trip and unknown-value rejection; the
  bare-array meta body parsed by the feature adapter; no fabricated total or range; "may have
  more" inferred from a full page only; the **contract-shape guard** for a future `pagination`
  block; and the raw-body 404 classified from the HTTP status with `message` preserved.
- `seo-redirect-list.component.spec.ts` (9) — no create/edit/delete/toggle/export affordance; no
  clickable header and no sort API; the exact filter key list; real-boolean `is_active`; label
  rendered without a duplicate numeric badge; tenant name resolution and `#id` fallback; paths
  LTR-isolated under `ar` with the mirrored arrow; the all-tenants badge.
- `seo-redirect-detail.component.spec.ts` (9) — record render; **raw-body 404 → not-found** with
  no `statusCode` in the body; non-404 → error state; non-numeric route id → not-found with no
  request; exactly one action ("back to list") and no form/toggle/delete; real-boolean
  `is_active`; `#id` tenant fallback; both paths LTR-isolated with copy controls under `ar`.
- `seo-meta-list.component.spec.ts` (13) — no create/edit/delete/toggle/export and **no row
  detail link**; no clickable header; the exact filter key list; entity-type options valued by the
  int; real-boolean `noindex` with the `danger` variant when set; tenant fallback; canonical URL
  LTR-isolated under `ar`; step footer instead of a pager with no total claimed; next/previous
  enablement; **empty page > 1 offering first-page recovery** rather than an empty state; and the
  real count reappearing the moment a `pagination` block arrives.

`node scripts/merge-i18n-fragments.mjs --check` accepts the fragment (identical key trees, every
Arabic value byte-different from its English twin).

### Visual checks actually performed

**No dev server was run** — the repository forbids it without an explicit request — so
**light/dark, LTR/RTL, mobile and desktop were reviewed at code level only**, not in a browser and
not against a screenshot. What was actually verified, by reading:

- all spacing and offsets use logical properties (`padding-inline`, `margin-inline-end`);
- the `from → to` order flips with `dir` via a plain flex row, and the arrow glyph is already
  remapped under `[dir='rtl']` by `styles/_rtl.scss:5-7` — no physical positioning is used;
- `<bdi dir="ltr">` on every path is asserted in the specs under an `ar` locale, at the attribute
  level only; jsdom does not run the bidi algorithm, so the _rendered_ result is unverified;
- dark-theme overrides are declared for the meta step footer (`:host-context(body.dark-theme)`),
  following the existing search-query-log port;
- `prefers-reduced-motion` disables every transition this feature adds;
- the 767px breakpoint stacks the toolbar, releases the truncated title and stretches the pager
  buttons, matching the shared table-card behaviour — but this was not observed rendering.

Recommended before sign-off: load `/seo/redirects` and `/seo/meta` in `ar` with dark mode on, at
375px and at desktop width, and confirm the path columns and the meta step footer.

### Backend limitations confirmed during implementation

All re-verified against source rather than carried over from the sections above:

1. **`GET /seo/meta` returns no pagination envelope** (`SeoController.php:69-72`) — the single most
   consequential gap. One-line fix: add a `SeoMetaCollection` mirroring
   `SeoRedirectCollection.php:11-24`. Until then the meta screen can show no total, no page count
   and no numbered pager. The frontend bypass is one file and self-announcing.
2. **No sorting anywhere** (`SeoRedirectRepository.php:81-86`,
   `SeoMetaOverrideRepository.php:201-206`). `hit_count DESC` is unreachable, so finding the
   highest-traffic redirects means paging through everything.
3. **`abort(404)` bypasses the response envelope** (`SeoController.php:52-54`; no
   `NotFoundHttpException` renderer in `bootstrap/app.php:88-157`). Harmless here only because the
   error interceptor happens to classify on the HTTP status; it is still inconsistent with every
   other admin endpoint, and a future body-first classifier would break this screen.
4. **`tenant` is never loaded or serialised** — not even queried
   (`SeoRedirectRepository.php:81-94`). The frontend resolves names from the cached dropdown; an
   id outside that window has no name at all.
5. **`entity_type` read/write mismatch** (`SeoMetaResource.php:16` vs
   `SeoMetaOverrideFilter.php:74-77`). Serialising `entity_type_value` alongside the slug, or
   accepting both in the filter, would remove the trap.
6. **`keywords`, `og_image` and `og_image_url` are invisible to the platform admin**
   (`SeoMetaOverride.php:35-36,44`) — the tenant-supplied asset an oversight surface would most
   want to review.
7. **No `GET /seo/meta/{id}`**, so a meta override cannot be deep-linked or refreshed on its own.
8. **No moderation capability at all.** This guard cannot deactivate a redirect or force `noindex`
   on abusive meta. If SEO abuse is a real risk there is no platform lever, and no frontend change
   can supply one.

### Open questions

- **SEO-OPEN-1 — should the meta screen keep stepping, or wait for the fix?** The step footer is a
  deliberate stopgap. If the `SeoMetaCollection` fix is near, restoring the standard pager is a
  small revert; if it is not, the footer is the honest UI. Needs a backend timeline.
- **SEO-OPEN-2 — is the missing `og_image` intentional?** A product question rather than a backend
  bug, but it removes the most reviewable field on the meta surface.
- **SEO-OPEN-3 — should `entity_id` link anywhere?** It is a real id in Products, Categories, CMS
  pages or Brands, and this app implements detail routes for three of those four. It is left
  unlinked because nothing in the payload proves the target exists or is visible to this operator,
  and a dead link on an oversight screen is worse than a plain number. Revisit if product wants the
  jump.
- **SEO-OPEN-4 — no `hit_count` threshold view.** Without sorting, "which redirects are dead
  config" cannot be answered from this UI at all. Blocked on limitation 2.
