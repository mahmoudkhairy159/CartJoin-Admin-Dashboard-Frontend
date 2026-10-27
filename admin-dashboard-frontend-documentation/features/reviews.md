# Reviews — Support (oversight + platform hide)

Cross-tenant product-review moderation: list, detail, and one write — **hide**, wired to a
`reviews.reject` permission, with no body and no delete. Verified against source 2026-09-04.

## Backend contract (verified against source)

`Modules/Review/routes/admin-api.php` — three routes; permissions in the controller constructor:

| Verb   | Path                             | Permission       | Purpose                        |
| ------ | -------------------------------- | ---------------- | ------------------------------ |
| GET    | `/api/admin/v1/reviews`          | `reviews.show`   | Cross-tenant list              |
| GET    | `/api/admin/v1/reviews/{review}` | `reviews.show`   | Detail with images + responses |
| DELETE | `/api/admin/v1/reviews/{review}` | `reviews.reject` | **Hide** (soft takedown)       |

ACL (`config/acl.php`): exactly `reviews.show` and `reviews.reject`. `per_page` read (default
15); fixed `latest()` order; unknown id → **404** (`findGlobal` + `abort`) on both show and
destroy.

## Response shape

The admin surface reuses the **User-namespace** `ReviewResource`: `id`, `product_id`, `user_id`,
`rating` (int 1–5), `title`, `body`, `status` (int) + `status_label` (localized),
`is_verified_purchase` (bool), `helpful_count` (int), `created_at`, `updated_at`; show adds
`images[]` and `responses[]` (whenLoaded). Standard `data` + `pagination` envelope. No money.

`ReviewStatus` (int): 1 pending, 2 approved, 3 rejected, 4 **hidden** — note hide sets `4`, a
distinct value from `rejected (3)`, so the UI can show "hidden by platform" vs "rejected by
tenant".

Filters (`ReviewFilter`, camelCase): `search`, `status`, `tenantId`, `productId`, `userId`,
`rating`, `isVerifiedPurchase`, `dateRange`.

## The write: hide, not delete

`DELETE /reviews/{review}` calls the moderation service's `hide()` → status `HIDDEN`, and
returns **200 with the updated resource — not 204**. Consequences:

- Confirm dialog states "This hides the review from the storefront" — it is reversible in
  principle (status change) but **no admin un-hide endpoint exists**; reversal is tenant-side.
  Say so in the dialog.
- No FormRequest, no body, no reason field — the audit trail is the permission gate itself.
- The row should stay visible in the list (status `hidden`) — do not remove it client-side.

## Constraints

1. Approval/rejection workflow is **tenant-owned**; the platform only has the visibility veto.
   No approve button here.
2. `status`/`status_label` follow the usual rule: chip colour from the int, text from the label.
3. `body`/`title` are user input — render as plain text, never `innerHTML`.
4. `documentation/modules/review.md` drifts: it omits the `show` route and the `/v1` prefix; the
   code above is authoritative.

---

## Implementation

Verified against backend source again during implementation. Everything above held, with **one
correction** and one addition:

- **Correction — there is no `tenant_id` on the wire.** The spec's response-shape section is
  right about every field it lists, but the admin surface reuses the User-namespace
  `ReviewResource` (`ReviewResource.php:13-28`), which emits **no `tenant_id` and no nested tenant
  object**. The column exists (`create_reviews_table.php:14-15`) and `?tenantId=` filters on it
  (`ReviewFilter.php:28-31`), but nothing comes back to render. A per-row owning-tenant column is
  therefore impossible — see REVIEW-OPEN-1 below.
- **Addition — `per_page` and ordering confirmed.** `Admin\ReviewController::index` reads
  `(int) $request->get('per_page', 15)` explicitly (`ReviewController.php:42`) with no cap, and
  `ReviewRepository::listGlobal()` is `Review::filter($filters)->latest()->paginate($perPage)`
  (`ReviewRepository.php:157-163`) — a hard-coded newest-first ordering with no `sortBy` branch.
- **Confirmed — DELETE returns 200 with a body.** `destroy()` resolves via `findGlobal`, `abort`s
  404 when missing, calls `ReviewModerationService::hide()` (which is
  `transition($review, ReviewStatus::HIDDEN, approved: false)`, `ReviewModerationService.php:45-48`)
  and returns `successResponse(new ReviewResource($hidden), …)` — **not** `204 No Content`.

### Files

| File                                                                  | Purpose                                                                                                                                                                         |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/domain/models/review.model.ts`                               | `Review`, `ReviewImage`, `ReviewResponse` typed field-for-field from the resource. `is_verified_purchase` is a real `boolean` — the resource applies `(bool)` over the tinyint. |
| `src/app/features/reviews/reviews.permissions.ts`                     | `{ show: 'reviews.show', hide: 'reviews.reject' }`, `as const satisfies Record<string, PermissionKey>` over generated keys.                                                     |
| `src/app/features/reviews/reviews.routes.ts`                          | Two lazy routes (`''`, `':id'`), both `canMatch: [permissionGuard]` on `reviews.show`. No form route — there is no POST or PUT.                                                 |
| `src/app/features/reviews/models/review-filters.model.ts`             | `ReviewFilters` + `REVIEW_FILTER_SPEC` for the seven legal keys; `REVIEW_SORTABLE_COLUMNS = []`; page sizes.                                                                    |
| `src/app/features/reviews/services/review-query.util.ts`              | The only place list params are built. `dateRange` via `rangeQueryParams`; no `sortBy`/`sortDirection`; no `X-Tenant-ID`.                                                        |
| `src/app/features/reviews/services/reviews-api.service.ts`            | `CrudApiService<Review>` on `reviews`; `listRecords()`, inherited `show()`, and `hide()` — which shadows the base `destroy()` because DELETE returns a `Review`, not `void`.    |
| `src/app/features/reviews/review-display.util.ts`                     | Status label map (from the generated enum), variant, icon, actor caption, headline fallback, star clamp.                                                                        |
| `src/app/features/reviews/review-response.util.ts`                    | Morph-safe responder label + destination, composed from `shared/utils/actor-label`.                                                                                             |
| `src/app/features/reviews/pages/review-list-view.ts`                  | Columns and filter definitions.                                                                                                                                                 |
| `src/app/features/reviews/pages/review-list/*`                        | List component, template, SCSS, spec.                                                                                                                                           |
| `src/app/features/reviews/pages/review-detail/*`                      | Detail component, template, SCSS, spec.                                                                                                                                         |
| `src/app/features/reviews/services/reviews-api.service.spec.ts`       | Contract spec for all three routes.                                                                                                                                             |
| `admin-dashboard-frontend-documentation/.i18n-fragments/reviews.json` | 135 en/ar leaf keys including `nav.reviews`. Not merged — run `node scripts/merge-i18n-fragments.mjs`.                                                                          |

Modified (shared registries, not feature files):

- `src/app/shared/utils/entity-destinations.ts` — added `review: { path: ['/reviews'], permission: REVIEW_PERMISSIONS.show }`, so a review row is a linkable destination.
- `src/app/features/relationships/related-detail-tabs.ts` — registered the `reviews` list and wired it to `tenant` (`tenantId`), `user` (`userId`) and a new `product` case (`productId`). All three filter methods verified in `ReviewFilter`.

### Tagus references ported

| Element                                  | Source                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| List card, header count, action row      | `app/dashboard/.../recent-orders` via `app-entity-card`                                                            |
| Table chrome, compact rows, row dot-menu | `app/tables/**` via `app-data-table`, `.dot-btn` + `.dotMenu two monthMenu`                                        |
| Status badges                            | `styles.scss` `.tagus-mat-table … .badge` / `.delivered` / `.outOfStock` via `app-status-chip`                     |
| Toolbar pills and scope badge            | `styles/_list-toolbar.scss` (the ported Tagus filter-bar recipe)                                                   |
| Detail hero, fact grid, tab card         | `app/pages/profile` + `styles/_entity-detail.scss` via `app-detail-header` / `app-detail-page` / `app-detail-tabs` |
| Destructive confirm                      | `app/ui-kit/dialog` `.create-dialog-box` via `app-confirm-dialog` (`destructive: true` → `--dangerColor`)          |
| Motion, tokens                           | `src/styles/_motion.scss`, `src/styles/_tokens.scss` — no new duration, radius, shadow or palette                  |

### Tests and results

Run with `npx ng test --filter "<name>"` (the flag is a **test-name regex**, not a path glob).

| Suite                                                                        | Result                  |
| ---------------------------------------------------------------------------- | ----------------------- |
| `ReviewsApiService`                                                          | **11 passed**           |
| `ReviewListComponent`                                                        | **14 passed**           |
| `ReviewDetailComponent`                                                      | **13 passed**           |
| `--filter "Review"` (all three)                                              | **38 passed**, 0 failed |
| `relatedDetailTabs` + `EntityLink` (regression on the two shared registries) | **13 passed**           |

What the specs pin down:

- All three paths and verbs; `per_page` sent explicitly; DELETE parses the **200 body** and asserts
  the result is `HIDDEN (4)` and specifically **not** `REJECTED (3)`; DELETE sends no request body.
- Every supported filter serialises (`dateRange` as `dateRange[0]`/`dateRange[1]`, never a joined
  scalar); `isVerifiedPurchase=0` is sent rather than dropped as falsy; smuggled keys
  (`vendorId`, `orderId`, `isActive`, `reason`) are never sent, asserted as an exact key-set
  equality; `sortBy`/`sortDirection` never sent; `X-Tenant-ID` absent on all three routes.
- Hide is behind the destructive confirm dialog, is not called when the dialog is dismissed,
  **keeps the row** and flips it to `hidden`, and is absent both on an already-hidden row and
  without the `reviews.reject` grant.
- No approve / reject / edit / create / export / bulk-checkbox control renders on either screen,
  and no `<form>` on the detail page.
- 403 toasts and leaves `SessionStore.admin()` and the credential intact; 404 on load, on a
  non-numeric route id, and mid-hide all render the not-found state with the session intact.
- A `<script>`/`<img onerror>` fixture renders as escaped text inside `<bdi dir="auto">`; no
  `script` or `img[src="x"]` node reaches the DOM.
- `rejected` and `hidden` render with different chip classes, different icons and different actor
  captions.

One real bug was caught by the compiler while writing these: the detail template originally put
`app-detail-header` in the same `@if` block as the page body, which Angular flags as **NG8011** —
the header silently falls into the default slot, _inside_ `app-detail-page`'s state switch, so the
record would stop being identifiable exactly when its body failed. Fixed by giving the header its
own `@if` block. (`SeoRedirectDetailComponent` still has this bug; flagged separately.)

### Visual checks

**No dev server was started and no browser rendering was observed** — the review of light/dark,
LTR/RTL, mobile and desktop was **code-level only**, against the Tagus partials and the existing
ported screens. Specifically checked by reading, not by looking:

- Every offset uses logical properties (`margin-inline-end`, `border-inline-start`,
  `padding-inline`), so RTL needs no mirrored rules.
- All colour comes from `_tokens.scss` / Tagus variables; `:host-context(body.dark-theme)` blocks
  cover the surfaces that hard-code a light value (quote card, star track, headings).
- Star rows carry `direction: ltr; unicode-bidi: isolate` so a 2-of-5 rating cannot read as 5-of-2
  in Arabic; all free text sits in `<bdi dir="auto">`.
- The only transition is the list's refresh opacity fade, using `--app-motion-duration`, and it is
  disabled under `prefers-reduced-motion`. No `transition: all`, no perpetual motion.
- Breakpoints: the list drops ellipsis truncation below 768px (the review text _is_ the content),
  the detail fact grid collapses to one column below 992px, and the photo grid retightens below
  576px.
- Keyboard: actions are real `<button>`s inside a Material menu; the status/verified indicators are
  non-interactive and carry no focus traps; ratings expose `aria-label` with the numeric value.

**Not verified:** actual rendered contrast ratios, real RTL glyph shaping, touch target sizes on a
device, and how a real `ReviewImage.path` resolves (see below).

### Backend limitations

| #   | Limitation                                                                                                      | Consequence                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **No un-hide endpoint.** The ACL has exactly `reviews.show` and `reviews.reject`.                               | The confirm dialog and a standing notice on the hidden record both say the reversal is tenant-side only. The action is not offered on an already-hidden row.       |
| 2   | **No sorting.** `listGlobal()` pins `->latest()`.                                                               | `REVIEW_SORTABLE_COLUMNS = []`; every header is a disabled `mat-sort-header`; `sortBy`/`sortDirection` are never sent.                                             |
| 3   | **No export** of either C4 pattern.                                                                             | No export button, no Job Center entry.                                                                                                                             |
| 4   | **No reason field.** `ReviewModerationService::transition()` notes the schema has no `rejection_reason` column. | The hide takes no input at all; the audit trail is the permission gate.                                                                                            |
| 5   | **No `tenant_id` in the resource** (REVIEW-OPEN-1).                                                             | No owning-tenant column. The scope is stated once in the toolbar: an "All tenants" badge, or the picked tenant's name once `?tenantId=` is set.                    |
| 6   | **No product `list-dropdown`** on the admin guard.                                                              | `productId` is a text box parsed by `positiveIntegerQueryValue`, not a picker. `userId` _does_ get a picker (`Modules/User/routes/admin-api.php:31`).              |
| 7   | **`ReviewImageResource` emits a raw `path`** with no URL accessor (REVIEW-OPEN-2).                              | Images render in a plain `<img>` with a load-error fallback caption rather than a broken-image glyph. Whether the path resolves in a real environment is untested. |
| 8   | **`product_id` has no FK** (`Review.php:63-71`).                                                                | A review can outlive its product; the link renders readable text and `app-entity-link` drops the anchor for a missing id or a missing show grant.                  |
| 9   | **`status_label` is a translation key**, not copy.                                                              | Chip text comes from the i18n catalogue keyed by the generated enum; `status_label` is a last-resort fallback only.                                                |

### Intentionally unsupported UI actions

Approve, reject-as-tenant, edit a review, author or edit a response, add/remove/reorder images,
bulk moderation, export, and hard delete. None has a route on `admin-api`; the component specs
assert each control is absent so a future refactor cannot quietly add one.
