# Phase 0 Research: Administration — Roles & Admins

**Feature**: `specs/002-administration-roles-admins`
**Date**: 2026-08-17

Every decision below was taken by reading backend source under
`Laravel-Multitenancy-Ecommerce-Single-DB/Modules/` and existing frontend source under `src/app/`.
File and line references are the evidence. Nothing here is inferred from prose documentation.

---

## R1 — List ordering: no client-controlled sort

**Decision**: Neither list exposes sortable columns. Both render the backend's fixed ordering
(`created_at desc`). The list query model reserves no sort keys, and the data table takes no sort
input in this iteration.

**Rationale**: `Modules/BaseModule/App/Http/Controllers/BaseController.php:114-120` calls
`getAll(filters:, with:, selected:, withCount:, perPage:)` using named arguments and never supplies
`sortBy` or `sortDirection`. Those parameters therefore keep their defaults
(`BaseService.php:30-31`), so `CustomBaseRepository::applySorting` (`:208-217`) always falls through
to `orderBy('created_at', 'desc')`. No controller in the Admin module reads a sort input from the
request; `AdminController::indexFilters` (`:65-68`) whitelists exactly
`['search', 'isActive', 'roleId', 'blocked']`, and `RoleController` does not override
`indexFilters` beyond the base whitelist. Sending a sort parameter would be silently ignored.

**Alternatives considered**:

- _Client-side sorting of the fetched page_ — rejected. It would sort only the 10 visible rows while
  appearing to sort the whole collection, which is a correctness defect, and Constitution IV
  prohibits client-side paging of a server-paginated resource for the same reason.
- _Sending a speculative `sort_by` parameter_ — rejected. Constitution "Project Standards" forbids
  inventing backend behavior; the parameter does not exist.

**Forward compatibility**: `RoleListQuery` / `AdminListQuery` (see `data-model.md`) are plain
interfaces consumed by one `toQueryParams` call. If the backend later reads a sort input, the change
is: add two optional fields to the query interface, add a sort output to the data table, and bind
them in the two list components. No service or contract rewrite.

**Open item**: OPEN-1 in `spec.md` remains open as a backend recommendation. It does not block this
feature. Note for whoever implements it: `applySorting` passes `$sortBy` straight into `orderBy()`,
so a request-supplied value must be whitelisted against an allowed-column list server-side.

---

## R2 — Admin create/update transport: method spoofing only when a file is present

**Decision**:

- **Create** — `POST /admins`. `FormData` when an avatar was chosen, JSON otherwise.
- **Update without an image** — `PUT /admins/{id}` with a JSON body.
- **Update with an image** — `POST /admins/{id}` with `FormData` carrying `_method=PUT`.

**Rationale**: `Modules/Admin/routes/admin-api.php:46` declares `Route::put('/{id}', 'update')`. PHP
does not populate `$_FILES` for a `PUT` body, so `AdminRepository::fileFields()`
(`AdminRepository.php:132-135`) and the `request()->hasFile('image')` check in
`CustomBaseRepository::createOne/updateOne` (`:77-84`) would never see the upload — the record would
save with every other field applied and the avatar silently dropped. That is the worst failure mode:
a success toast with missing data. Laravel's `_method` form-field spoofing routes a `POST` to the
`PUT` route while keeping multipart parsing intact, which is why it is the standard remedy. Confirmed
by the user as the intended contract.

**Alternatives considered**:

- _Always send `FormData`_ — rejected. Laravel casts every multipart value to a string, so
  `is_active`/`blocked` would arrive as `"1"`/`"0"`. The `in:1,0` rule accepts those, but it makes
  the wire format depend on an unrelated detail, and omitting an absent optional password becomes
  fiddly. JSON stays the default; multipart is the exception.
- _Two-step upload (upload image, then submit a key)_ — rejected. That is the presigned-upload
  pattern used elsewhere in the platform; the Admin module has no presigned endpoint and takes the
  file inline.

**Consequence for `CrudApiService`**: its `update()` currently issues
`POST {resourcePath}/{id}` (`crud-api.service.ts:32-34`), which does not match this route. See R3.

**Backend follow-ups recorded (not performed — that repo is a read-only reference)**: document the
`POST` + `_method=PUT` multipart contract in `documentation/modules/admin.md` and
`api-reference.md`; add a feature test for a method-spoofed multipart update; add a feature test for
the self-update 403.

---

## R3 — `CrudApiService.update` verb correction

**Decision**: Change the base `update()` to issue `PUT {resourcePath}/{id}`, and add a separate
`updateMultipart()` that issues `POST {resourcePath}/{id}` with `_method=PUT` appended to the
`FormData`. Feature services call whichever the route requires.

**Rationale**: The current `update()` POSTs to the collection-item path
(`crud-api.service.ts:32-34`), which matches no route in the Admin module — `POST /admins/{id}` is
not registered, so it would 405. Roles and Admins both declare `PUT` for update. Making the base
class correct here matters disproportionately because this feature is the blueprint every later CRUD
clones; leaving the wrong verb in the base class would propagate it 58 times.

**Risk check**: `update()` has no existing callers — `grep` over `src/app` finds `CrudApiService`
referenced only by its own definition, since no feature service exists yet. The change is safe.

**Alternatives considered**:

- _Override `update()` in each feature service_ — rejected. Two overrides now, dozens later, all
  correcting the same base-class defect.
- _Make the base `update()` detect `FormData` and switch verbs implicitly_ — rejected. Implicit
  transport switching hides a meaningful difference; the plan requires the call site to be explicit
  about which contract it is using.

---

## R4 — Pagination and filter parameter shape

**Decision**: Send `per_page` (snake_case) for page size, `page` for the page index, and camelCase
filter keys exactly as each backend filter declares them. Page size default 10, offered as 10/25/50.

**Rationale**: `BaseController::handleIndex:119` reads `(int) $request->get('per_page', 10)`;
`->paginate($perPage)` (`BaseService.php:37`) makes Laravel read `page` from the query string.
Filter names come from the filter classes, not from a convention:
`AdminsFilter` (`:11-37`) declares `search`, `roleId`, `isActive`, `blocked`; `RolesFilter` (`:11-16`)
declares only `search`, matching on the translated name via `whereTranslationLike`. The mixed casing
(`per_page` alongside `roleId`) is real and must not be "tidied".

`toQueryParams` (`query-params.util.ts`) already drops `null`, `undefined`, and `''`, so cleared
filters are simply omitted.

**Booleans**: `isActive` and `blocked` are compared with a bare `where()`, so they must be sent as
`1`/`0`, never `true`/`false`. Same for the `is_active`/`blocked` write fields, which are validated
`in:1,0` (`StoreAdminRequest.php:27-28`).

---

## R5 — Filter state lives in the URL query

**Decision**: Both lists derive their query state from `ActivatedRoute.queryParamMap` via a signal,
and every filter change is a `router.navigate` with `queryParamsHandling: 'merge'` and
`replaceUrl: true`. Search input is debounced 300 ms before it reaches the URL. Changing any filter
resets `page` to 1.

**Rationale**: Constitution V requires cross-tenant filter state in the URL; the master plan applies
the same rule to all list filters so a filtered view is shareable and survives reload (FR-024).
Deriving state _from_ the URL rather than mirroring it into a store means back/forward navigation
and a pasted link are automatically correct, with one source of truth.

`replaceUrl: true` keeps typing in the search box from filling the history stack. Resetting `page`
prevents the "filtered to 3 results but still on page 4" empty screen.

**Out-of-range page recovery**: when a response returns `pagination.current_page > last_page` with an
empty page, the list navigates once to `last_page` (or drops `page` when `total` is 0). Guarded by a
flag so it cannot loop.

---

## R6 — Permission catalogue shape and grouping

**Decision**: `GET /permissions` returns an **object keyed by resource slug**, not an array. Model it
as `Record<string, PermissionGroupResponse>` where each group is
`{ name: string; sort: number; permissions: { key: string; name: string }[] }`. Render groups sorted
by `sort`, using each group's `name` and each permission's `name` as already-localized display text.

**Rationale**: `PermissionsController::index` returns `permissionService->getAllPermissions()`
(`:38-51`), which delegates to `PermissionRepository::getAllPermissions()` → `core()->getACL()`.
`Core::getACL()` (`app/Helpers/Core.php:10-18`) does
`collect(config('acl'))->sortBy('sort')->map(...)->toArray()` — `sortBy` on a Collection **preserves
string keys**, so the JSON is an object keyed by `roles`, `admins`, … not a list. Each module's
`config/acl.php` supplies the group shape; `Modules/Admin/config/acl.php` shows
`name`, `sort`, and `permissions[]` of `{key, name}`.

`localizePermissionGroup` (`Core.php:43-62`) resolves any value containing `::` through `__()`, so
group and permission names arrive already translated in the request's locale. The frontend must
therefore **display them as-is**, not look them up in its own catalogue.

**Unlabelled permission fallback (spec edge case)**: if a group or permission arrives without a
usable `name`, display the raw `key`. Never render a blank row and never drop the checkbox — a
hidden permission cannot be granted or revoked, which would silently corrupt a role on save.

**Typing**: `key` is typed as `PermissionKey` at the boundary only after validating membership
against the generated union; unknown keys (backend added a permission the frontend has not
regenerated) are kept as opaque strings and still rendered, so the matrix degrades gracefully
instead of throwing. Constitution I forbids parsing keys — grouping comes from the payload's own
structure, never from splitting the key on `.`.

**Caching**: cached for the session (reference data, per the master plan's caching rule). Roles and
admins lists are never cached.

---

## R7 — `permission_type`: int on read, string on write

**Decision**: Read as `RolePermissionType` (`1 | 2`) from the generated enum. Write as the literal
string `'all' | 'custom'`. The form control holds the int; a mapper converts on submit.

**Rationale**: `RoleResource`/`BaseRoleResource` serialize `$this->permission_type`, which
`RolePermissionTypeCast::get` (`:13-24`) returns as a `RolePermissionType` enum instance; Laravel
JSON-encodes a backed enum to its **int** value. On write, `StoreRoleRequest`/`UpdateRoleRequest`
both validate `'permission_type' => ['required', 'in:all,custom']` (`:38`), and
`RolePermissionTypeCast::set` (`:40-43`) maps the string through `fromLabel()`. Sending the int on
write fails validation; expecting the string on read is wrong. This is contract correction C2.

`RolePermissionType` and its label map are already generated at
`src/app/domain/enums/role-permission-type.ts`. The generated labels (`'All'`, `'Custom'`) are
English fallbacks, so the chip renders through i18n keys instead, per the generator's own note.

**`permissions` when type is `all`**: `RoleService::normalizePermissions` (`:38-45`) nulls the array
whenever `permission_type === 'all'`. The form therefore omits `permissions` entirely for an All
role rather than sending `[]`, and the detail screen renders "grants everything" rather than an
empty list.

---

## R8 — Message-only success responses

**Decision**: Treat create, update, delete, deactivate, reactivate, and toggle as **message-only**.
Read the message from the envelope, toast it, and navigate. Never read `data.id`.

**Rationale**: Every one of those actions returns `messageResponse(...)`, which emits an envelope
with no `data` key — see `AdminController::store:131`, `update:155`, `destroy:171`,
`deactivateAdmin:193-199`, `reactivateAdmin:218-224`, `toggleIsActive:244-250`, and
`RoleController::store:179`, `update:203`, `destroy:231`. `ApiClient.unwrap` (`:76-86`) returns
`undefined` when `data` is absent, so the service's `Observable<T | undefined>` resolves to
`undefined` on success — which is a success, not a failure.

**Consequence**: `ApiClient.unwrap` discards `message`, so the component cannot read the server's
text from the unwrapped value. Toast copy therefore comes from the frontend i18n catalogue for the
happy path. Server messages still reach the user on the paths that matter — failures — because
`mapHttpError` (`error.interceptor.ts`) preserves `body.message` into `ApiError.message`. This
matters for the deactivate/reactivate "already in that state" case: that is a **200 success** whose
only distinguishing signal is the server's message string, which the frontend cannot see. See R9.

---

## R9 — Deactivate / reactivate idempotency reporting

**Decision**: After a successful deactivate or reactivate, refetch the affected record (list refresh,
or `show()` on the detail screen) and toast a generic success key. Do not attempt to distinguish
"changed" from "already in that state" from the response.

**Rationale**: The backend distinguishes them **only** by message text —
`deactivateAdmin` returns `deactivated-successfully` vs `already-deactivated` (`:193-199`), both with
`success: true, statusCode: 200` and no `data`. `ApiClient.unwrap` drops the message (R8), and there
is no `changed` flag on the wire (`AdminService::deactivateAdmin:97-100` computes `changed` but the
controller consumes it to pick a message rather than returning it).

Since the final state is identical either way — that is the point of idempotency — refetching and
showing the resulting state is honest and sufficient. Spec scenarios US4-2 and US4-3 are satisfied by
the observable outcome (the admin remains inactive; repeating is harmless).

**Recorded as a known limitation** rather than solved by parsing message strings, which would be
brittle and would break under Arabic locale.

**Alternative considered**: extending `ApiClient` to surface the envelope `message` alongside `data`.
Rejected for this feature — it changes a core boundary every existing caller depends on, for a
cosmetic gain. Recorded as a candidate improvement in `plan.md` Complexity Tracking.

---

## R10 — Privilege refusals (403) must not be mistaken for session failures

**Decision**: Let the global error interceptor toast the 403, and additionally surface the server's
message inline on form screens. Never sign out, never route to `/forbidden` for an action-level 403.

**Rationale**: `errorInterceptor` already toasts 403 unless `SKIP_FORBIDDEN_TOAST` is set, and only
401 triggers token renewal (`shouldRenew`) — so 403 cannot log the user out today. The refusals are
routine here and each carries a distinct localized message from
`AdminPrivilegePolicy`: `cannot-assign-privileged-role`, `cannot-assign-role-beyond-grant`,
`cannot-mutate-privileged-admin`, `cannot-mutate-more-privileged-admin`,
`cannot-change-own-security-fields`, `cannot-change-own-status`, `cannot-delete-self`,
`cannot-disable-last-privileged-admin`, plus the role-side `cannot-grant-all-permission-type` and
`cannot-grant-permissions-beyond-grant`.

`createAsyncFormSubmit().fail()` already routes a non-422 status to
`summary = error.message` (the server text) via `resolveFailure`, so form screens get the inline
message with no new machinery. Form screens set `SKIP_FORBIDDEN_TOAST` to avoid a toast _and_ an
inline banner saying the same thing; list-screen actions leave the toast on.

**Self-update note (confirmed by user)**: `assertCanUpdateAdmin:111-115` throws
`cannot-change-own-security-fields` when the actor changes their own `role_id`, `is_active`, or
`blocked`. The frontend does not replicate this rule — it depends on server-side state the client
cannot evaluate — it surfaces the message. Per FR-005 the interface must handle a refusal for an
action it chose to display.

---

## R11 — Role deletion refusals are 400, not 403

**Decision**: Handle role delete failure by status: `400` → show `error.message` in a toast and stay
(covers both super-admin protection and role-in-use), `403` → privilege refusal, `404` → not-found.
Hide the delete control entirely for role id `1`.

**Rationale**: `RoleController::destroy` (`:226-241`) catches `CannotDeleteSuperAdminRoleException`
and `RoleInUseException` and returns `messageResponse($e->getMessage(), false, 400)` — a **400 with
`success: false`**, not a 403 and not a 422. `RoleService::deleteOne` (`:106-144`) orders the checks:
super-admin id → 400; not found → 404; in-use → 400 with the assignment count interpolated into the
message. `Role::SUPER_ADMIN_ID = 1` (`Role.php:40`) is a stable constant, so hiding delete for id 1
is safe pre-emptive UX; the server remains the enforcement point.

The 400 body carries `message` but no `errors`, so `mapHttpError` produces
`{statusCode: 400, message: '<localized text>'}` and the message is displayed verbatim — it is
already localized server-side and contains the count.

---

## R12 — Export/import job polling

**Decision**: Poll `GET /admins/export/{job}/status` every **3 seconds**, starting immediately after
the `202`. Stop on `COMPLETED`, `FAILED`, or `EXPIRED`; stop after **40 polls (~2 minutes)** with a
timeout state offering a manual re-check; stop on component destroy. Implemented with `timer(0, 3000)`

- `switchMap` + `takeUntilDestroyed`, plus a `takeWhile` on the terminal predicate.

**Rationale**: Constitution IV requires every poll to declare its interval and stop condition and to
tear down explicitly. Three seconds is short enough that a small export feels responsive and long
enough that a queued job does not generate meaningful load. The absolute cap prevents an
indefinitely-`QUEUED` job (stalled worker) from polling forever.

**Status is a name string**: `AdminService::export` returns `'status' => $job->status->name`
(`:209`) and `showExportJob` the same (`:248`) — so the wire value is `"QUEUED"`, `"PROCESSING"`,
`"COMPLETED"`, `"FAILED"`, `"EXPIRED"`, **not** the int backing the enum. The generated
`AdminExportJobStatus` enum is int-backed, so it cannot be used to _parse_ the wire value; the
frontend declares a string-literal union for the wire and maps to display labels. This is contract
correction C4 and the single most likely place to introduce a bug.

**Expired is reported two ways** and both must be handled: `showExportJob` (`:238-244`) returns
`success: false` with the `job_expired` message (an error envelope) when a `COMPLETED` job has
expired — so an expiry can arrive as a **failed HTTP response**, not as a `status: "EXPIRED"` string.
Treat both as the expired state and offer re-run.

**Empty export**: `export()` (`:184-190`) returns `success: false` with `no_admins_found` when the
filter matches nothing, which `handleExportJobResult` maps to **400** — so "nothing to export" is an
error response, not a job. Surface the message; do not start polling.

**Job ownership**: `findOwnedExportJob` (`:312-320`) returns null for another admin's job, producing
a not-found message. Present as not-found, not as a permission error.

**Import preview** polls `GET /admins/import/validate/{job}/status` with identical mechanics; on
`COMPLETED` the payload carries `preview` (from `stats_snapshot`) instead of `row_count` (`:255-256`).

**Direct import** (`POST /admins/import`) returns a `job_id` but has **no status endpoint** — the
route list has `import.validate.status` only, and `AdminService::import` (`:322-354`) dispatches
`ImportAdminsJob` without creating an `AdminExportJob` row. So a direct import is fire-and-forget:
confirm dispatch, tell the user it is processing in the background, and do not poll. Only the
_validate_ path is pollable.

---

## R13 — Client-side file limits

**Decision**: Avatar — reuse `ADMIN_AVATAR_MAX_BYTES` (`5000 * 1024`) and `ADMIN_AVATAR_TYPES` from
`shared/validators/admin-auth.validators.ts` via the existing `validateAdminAvatar(file)`. Import —
new constants `ADMIN_IMPORT_MAX_BYTES = 10240 * 1024` and the `xlsx/xls/csv` type list, enforced
before upload.

**Rationale**: Laravel's `max:` on a file rule is **kilobytes**. `StoreAdminRequest:31` has
`max:5000` → 5,120,000 bytes, _not_ 5 MiB (5,242,880) and not 5 MB (5,000,000).
`ImportAdminsRequest:20` has `max:10240` → 10,485,760 bytes. The existing avatar constant already
encodes this correctly, so it is reused rather than restated. `chunk_size` is `nullable|integer|min:10|max:1000`
(`:22-27`) and `override` accepts `'true'|'false'|'1'|'0'|1|0` (`:28`).

---

## R14 — Translatable role fields and 422 mapping

**Decision**: The role form uses a nested `FormGroup` per locale: `en: { name, description }`,
`ar: { name, description }`. `mapLaravelErrorsToForm` is used unchanged.

**Rationale**: `StoreRoleRequest::rules` (`:19-36`) builds keys as `"{$locale}.name"` and
`"{$locale}.description"` for every locale in `core()->getSupportedLanguagesKeys()`, so a 422 body
uses dotted field paths like `en.name`. `FormGroup.get('en.name')` resolves dotted paths natively,
and `mapLaravelErrorsToForm` (`form-errors.ts:29-52`) calls `form.get(controlName)` directly — so
nested groups make the mapping work with **no alias table**. A flat `enName` control would need one.

Uniqueness is scoped per locale (`Rule::unique('role_translations','name')->where('locale', $locale)`),
so a duplicate English name errors on `en.name` alone — exactly the behaviour FR-046 and spec
scenario US1-6 require. Update ignores the current role via `->ignore($this->route('id'), 'role_id')`.

Description is `nullable|string|max:5000|min:6` — the `min:6` applies only when a value is present,
so the frontend validator must be conditional, not a plain `Validators.minLength(6)` on a required-
less control (an empty string must remain valid; the control is normalized to `null` when blank).

---

## R15 — Role picker source

**Decision**: Populate the admin form's role selector from `GET /roles/list-dropdown`, cached for the
session. Not from `GET /roles`.

**Rationale**: The route exists (`admin-api.php:31`) and is deliberately outside the permission
middleware — `RoleController`'s constructor applies `permission:roles.show` only to `['index','show']`
(`:39`), so an actor holding `admins.create` but not `roles.show` can still populate the picker. Using
the paginated index instead would 403 for exactly the operator who needs it most.

Response shape is `{ data: [...], pagination: {...} }` (`RoleDropdownCollection`), so it is a
`Paginated<RoleOption>` like any other list. `RoleDropdownResource` uses `adminDropdownFields($this->name)`.
`listDropdown` passes `perPage: AdminDropdown::perPageFromRequestDefault(10)` (`RoleController:145`),
so the default page is 10 — the picker must request a larger `per_page` or paginate as the user
searches. The plan requests `per_page=100` and filters server-side by `search` for larger tenants.

**Note**: `RoleController::listDropdown` passes `$selected = ['id']` (`:143`) while
`RoleDropdownResource` reads `$this->name`. `name` is a translation-relation accessor rather than a
column, so it resolves through the loaded translation rather than the `select` list. Verify the
rendered label is non-empty during implementation (`quickstart.md` step 6); if it comes back blank,
fall back to `GET /roles/list`, which selects all columns and counts.

---

## R16 — Reuse inventory (what already exists)

Confirmed present and reused as-is — no reimplementation:

| Need                                                                  | Existing asset                                              |
| --------------------------------------------------------------------- | ----------------------------------------------------------- |
| Envelope + pagination normalization (`data`/`items` → `Paginated<T>`) | `core/api/api-client.service.ts:88-111`                     |
| Query param serialization, empty-value dropping                       | `core/api/query-params.util.ts`                             |
| 422 → field mapping, dotted paths supported                           | `shared/forms/form-errors.ts`                               |
| Submit lifecycle, 429 cooldown, status→summary                        | `shared/forms/async-form-submit.ts`                         |
| Permission checks (`ALL` short-circuit)                               | `core/authorization/permission.service.ts`                  |
| `*appHasPermission` structural directive                              | `core/authorization/has-permission.directive.ts`            |
| Route guarding by `data.permission`                                   | `core/guards/permission.guard.ts`                           |
| Unsaved-changes confirmation                                          | `core/guards/unsaved-changes.guard.ts`                      |
| Confirm / type-to-confirm dialogs                                     | `shared/components/{confirm-dialog,type-to-confirm-dialog}` |
| Empty and error states                                                | `shared/components/{empty-state,error-state}`               |
| Status chip with label map                                            | `shared/components/status-chip`                             |
| Avatar picker with preview + validation                               | `shared/components/avatar-field` + `validateAdminAvatar`    |
| Name/email/phone/password/birth-date validators                       | `shared/validators/admin-auth.validators.ts`                |
| 403 toast, 401-only renewal, `Retry-After`                            | `core/interceptors/error.interceptor.ts`                    |
| Nav model with permission field                                       | `core/models/nav-item.model.ts`                             |

**To be built** (none has an equivalent): `data-table`, `filter-bar`, `translatable-input`,
`permission-matrix`, `entity-select`, `export-button`, `import-dialog`, `export-job.service`, and a
`not-found-state` component (the existing `not-found` is a full route component, not an inline state).

---

## R17 — Tagus design sources

**Decision**: Port from these specific template files rather than inventing markup.

| Screen                                             | Tagus source under `/tagus/src/app/`       |
| -------------------------------------------------- | ------------------------------------------ |
| Table chrome, `tagus-card`, header + overflow menu | `tables/data-table/`                       |
| List row with avatar + title + subtitle            | `pages/ecommerce-page/products-customers/` |
| Form layout, field grouping, actions row           | `forms/basic-form/`                        |
| Dialogs                                            | `ui-kit/dialog/`                           |
| Checkboxes for the matrix                          | `ui-kit/checkbox/` + expansion panels      |
| Detail header card                                 | `pages/profile/` and the account card      |
| Chips / badges                                     | `ui-kit/chips/`                            |

Behavior is rewritten with signals and server-side data; Tagus's `MatTableDataSource` client-side
paging is explicitly **not** copied (Constitution IV). Template source is never committed
(ThemeForest license, `.gitignore`), and no demo photography is used.

---

## R18 — Testing approach

**Decision**: Vitest via `@angular/build:unit-test`, matching existing specs.

- **Service unit tests** assert URL **and verb** against the route file for every method, using
  `HttpTestingController`: `expectOne({ method: 'PUT', url: '.../roles/1' })`. Also assert
  `permission_type` is `'custom'` (string) on write while the parsed read model carries `2` (int),
  and that a method-spoofed multipart update posts with `_method=PUT` in the body.
- **Component tests** for both lists (loading, empty, filtered-empty, error, permission-gated
  actions, URL-driven filters) and both forms (validation, 422 field mapping including `en.name`,
  privilege 403 inline message, unsaved-changes).
- **Export job service** tests with fake timers: stops on each terminal status, stops on destroy,
  handles the `success: false` expired envelope, and does not poll after a 400 empty-export.

No test gaps are planned. Any that arise must be recorded per Constitution II with reason, risk,
owner, and follow-up date.
