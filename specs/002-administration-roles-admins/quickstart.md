# Quickstart: Verifying Administration — Roles & Admins

**Feature**: `specs/002-administration-roles-admins`
**Audience**: whoever implements or reviews this feature

A runnable verification guide. Each scenario names what to do and what must be observed. Contract
details live in [`contracts/`](./contracts/); type shapes in [`data-model.md`](./data-model.md);
the reasoning behind each decision in [`research.md`](./research.md).

---

## Prerequisites

- Backend running and reachable at the `apiBaseUrl` in `src/environments/environment.ts`, seeded
  with at least: the super-admin role (id `1`), one additional role, and 2+ administrators.
- A fully-privileged sign-in (`permission_type = ALL`) and, for the gating scenarios, a
  limited operator whose role grants only `admins.show`.
- Generated artifacts current: `npm run gen:types:check` passes.

```bash
npm run gen:types:check
```

Run the dev server only when asked — per project policy, build and serve commands are not run
automatically.

```bash
ng serve
```

---

## Test commands

```bash
ng test
```

Single spec while iterating:

```bash
ng test --filter roles-api
```

**Required specs** (Constitution II — none may be skipped):

| Spec                                                           | Proves                                                                                                                                                                       |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `roles-api.service.spec.ts`                                    | Every path **and verb** vs `admin-api.php:29-37`; `permission_type` is `'custom'` (string) on write while parsed reads carry `2` (int); `permissions` omitted when `all`     |
| `admins-api.service.spec.ts`                                   | Every path and verb vs `admin-api.php:41-58`; update is `PUT`; multipart update is `POST` with `_method=PUT`; no `username` in update payload; `isActive` serializes `1`/`0` |
| `permissions-api.service.spec.ts`                              | Catalogue parsed as a **keyed object**, groups ordered by `sort`, unlabelled entries fall back to the raw key                                                                |
| `export-job.service.spec.ts`                                   | Polls at 3 s; stops on `COMPLETED`/`FAILED`/`EXPIRED`; stops on destroy; caps at 40 polls; treats the `success:false` expired envelope as expired                            |
| `role-list.component.spec.ts` / `admin-list.component.spec.ts` | Loading, empty, filtered-empty, error+retry states; URL-driven filters; permission-gated actions                                                                             |
| `role-form.component.spec.ts` / `admin-form.component.spec.ts` | Field validation; 422 mapping incl. `en.name`; 403 inline message; unsaved-changes guard                                                                                     |

---

## Scenario 1 — Navigation gating (US3)

1. Sign in as the fully-privileged operator.
2. **Observe**: sidebar shows **Administration** with **Roles** and **Admins**.
3. Sign in as the operator holding only `admins.show`.
4. **Observe**: Administration is present with **Admins only** — no Roles entry.
5. Navigate directly to `/roles`.
6. **Observe**: the forbidden state renders. **The session survives — no redirect to login.**

> A role granting neither permission must hide the group entirely.

---

## Scenario 2 — Roles list, search, and URL state (US1)

1. Open `/roles`.
2. **Observe**: name, description, a permission-type chip (All/Custom), assigned-admin count, actions.
3. **Observe** in the network panel: `GET /api/admin/v1/roles?page=1&per_page=10`.
4. Type a partial role name into search.
5. **Observe**: one debounced request with `&search=…`; the address bar carries `?search=…`.
6. Reload the browser.
7. **Observe**: the search is still applied and the same results render.
8. Clear the search.
9. **Observe**: `search` is **absent** from the query string, not sent empty.

**No column is sortable** — the endpoint accepts no sort parameter (research R1). A sortable header
appearing here is a defect.

---

## Scenario 3 — Create a Custom role (US1)

1. `/roles/new`. Fill English and Arabic names; select **Custom**.
2. **Observe**: the permission matrix appears, grouped by resource area, group labels already
   localized by the server.
3. Save with **no** permission ticked → rejected, message on the permission control.
4. Tick 2–3 permissions and save.
5. **Observe** the request body:

```jsonc
{ "en": {...}, "ar": {...}, "permission_type": "custom", "permissions": ["…","…"] }
```

`permission_type` must be the **string** `"custom"`, never `2`.

6. **Observe**: `201`, success toast, navigation back to the list, new role present.

> The response is **message-only** (no `data`) — success must not depend on a returned id.

---

## Scenario 4 — Create an "All" role, and duplicate-name mapping (US1)

1. `/roles/new`, select **All**.
2. **Observe**: the matrix is hidden and not required.
3. Save. **Observe**: body has `"permission_type": "all"` and **no `permissions` key**.
4. Create another role reusing an existing English name.
5. **Observe**: `422`, and the error lands on the **English name field specifically** — not a generic
   banner, and not on the Arabic field.

---

## Scenario 5 — Role deletion refusals (US1)

1. Find the super-admin role (id `1`) in the list.
2. **Observe**: **no delete action** is offered.
3. Delete a role that has administrators assigned; confirm the dialog.
4. **Observe**: `400`, and the server's message — including the assignment count — is displayed. The
   operator stays on the page and stays signed in.

> These are `400`, not `403` or `422` (research R11).

---

## Scenario 6 — Admin form role picker (US2)

1. Open `/admins/new`.
2. **Observe**: the role selector loads from `GET /roles/list-dropdown` — **not** `GET /roles`.
3. **Observe**: every option shows a non-empty label.

> If labels come back blank, `listDropdown`'s `$selected = ['id']` is starving the translated `name`
> accessor — fall back to `GET /roles/list` (research R15). Check this early.

4. Sign in as an operator with `admins.create` but **without** `roles.show`; reopen the form.
5. **Observe**: the picker still populates (the dropdown route is outside the permission middleware).

---

## Scenario 7 — Create an administrator (US2)

1. `/admins/new`. Submit empty → per-field required errors.
2. Enter a 5-character name → min-length error (backend `min:6`).
3. Enter `01234567890` (no `+`) → format error (backend `^\+\d{10,15}$`).
4. Enter `password` → policy error (needs upper, lower, digit, symbol, 8+).
5. Fill everything validly, **leave username blank**, no avatar. Save.
6. **Observe**: `POST /admins`, JSON body, and **no `username` key at all** (not `""`, not `null`).
7. **Observe**: `201`, toast, back to the list, server-generated username visible on the row.
8. Create another admin reusing an existing email.
9. **Observe**: `422` mapped onto the **email** field.

---

## Scenario 8 — Avatar limits and the multipart update (US2 / OPEN-2)

1. On the create form, choose a `.gif`, then a >5,000 KB image.
2. **Observe**: both rejected locally with a clear message; **no network request is made**.

> The limit is `5000 * 1024` bytes — Laravel `max:5000` is **kilobytes**, not 5 MiB (research R13).

3. Choose a valid image and save. **Observe**: `POST /admins`, `multipart/form-data`, field `image`.
4. Edit an existing admin, change only the name, no new image. Save.
5. **Observe**: `PUT /admins/{id}` with a **JSON** body, and **no `username` field**.
6. Edit again, this time attaching a new avatar. Save.
7. **Observe**: `POST /admins/{id}`, `multipart/form-data`, containing **`_method=PUT`**.
8. **Observe**: reload the detail page — **the new avatar is actually persisted.**

> Step 8 is the whole point. A `PUT` multipart would return `200` with every other field saved and
> the image silently dropped.

9. Edit and save with the password fields left empty.
10. **Observe**: no `password` key is sent, and the admin can still sign in with the old password.

---

## Scenario 9 — Filters survive reload (US2)

1. On `/admins`, set search, role, active, and blocked filters.
2. **Observe** one request carrying `search`, `roleId`, `isActive`, `blocked` — `isActive` and
   `blocked` as `1`/`0`, **never** `true`/`false`.
3. **Observe** the address bar carries all four.
4. Reload → identical filters and results.
5. Copy the URL into a new tab → identical view.
6. Change a filter while on page 3 → **page resets to 1**.

---

## Scenario 10 — Deactivate / reactivate idempotency (US4)

1. Deactivate an active admin; confirm. **Observe**: `POST /admins/{id}/deactivate`, row shows inactive.
2. Deactivate the same admin again. **Observe**: `200`, the admin **stays inactive** — never flips back.
3. Reactivate; repeat. **Observe**: `200`, stays active.
4. Use the active-state switch. **Observe**: `POST /admins/{id}/toggle-status` — **not** the
   deactivate route.
5. As an operator without `admins.deactivate`, **observe** the deactivate control is absent while
   reactivate may still show.

> The UI cannot distinguish "changed" from "already in that state" — the server signals it only in
> the discarded `message`. Refetching and showing the resulting state is the intended behavior
> (research R9).

---

## Scenario 11 — Privilege refusals keep the session (US5)

As a **limited** operator (not `permission_type = ALL`):

| Attempt                                           | Expected                                     |
| ------------------------------------------------- | -------------------------------------------- |
| Create/edit a role with **All**                   | `403`, server message shown, still signed in |
| Assign a role with permissions you lack           | `403`, message shown                         |
| Edit an admin more privileged than you            | `403`, message shown                         |
| Delete your own account                           | `403` `cannot-delete-self`                   |
| Change your **own** role / active / blocked       | `403` `cannot-change-own-security-fields`    |
| Deactivate the last active fully-privileged admin | `403` `cannot-disable-last-privileged-admin` |

**In every case**: no sign-out, no generic error page, no redirect to `/forbidden` — the message
appears inline on forms and as a toast from list actions.

---

## Scenario 12 — Async export (US6)

1. On `/admins`, apply a filter, then start an export.
2. **Observe**: `POST /admins/export` → **`202`** with `job_id`, and `status` as the **string**
   `"QUEUED"` — not `1`.
3. **Observe**: `GET /admins/export/{job}/status` every ~3 s.
4. On `COMPLETED`: **observe** polling **stops** and a download appears. Download → file arrives.
5. Start an export and navigate away mid-poll. **Observe**: polling stops immediately (no further
   requests in the network panel).
6. Filter to something matching **no** admins, then export.
7. **Observe**: `400` with the "no admins found" message and **no polling starts**.
8. For an expired job: **observe** a re-run action, never a dead download link.

> Expiry can arrive either as `status: "EXPIRED"` **or** as a `success: false` envelope with the
> `job_expired` message. Both must land in the expired state (research R12).

---

## Scenario 13 — Import (US6)

1. Open the import dialog; choose a `.txt`, then a >10,240 KB file.
2. **Observe**: both rejected before upload; no request.
3. Choose a valid `.xlsx` and run **Validate**.
4. **Observe**: `POST /admins/import/validate`, then polling of
   `GET /admins/import/validate/{job}/status`; the preview renders on `COMPLETED`.
5. Run the real **Import**.
6. **Observe**: `POST /admins/import` returns a `job_id` and the UI reports background processing
   **without polling** — there is no import status route (research R12).
7. Set `chunk_size` outside 10–1000. **Observe**: rejected client-side.

---

## Scenario 14 — Screen states (US7)

Force each and confirm it is visually distinct:

| State             | How to force            | Expected                                            |
| ----------------- | ----------------------- | --------------------------------------------------- |
| Loading           | throttle the network    | Loading indication; stale rows not shown as current |
| Empty             | empty resource          | Empty state, with a create action when permitted    |
| Filtered-empty    | filter matching nothing | Distinct empty state offering **clear filters**     |
| Error             | stop the backend, retry | Error state with a working retry                    |
| Not-found         | `/roles/999999`         | Not-found state, **still signed in**                |
| Out-of-range page | `?page=99`              | Recovers to a valid page; does not loop             |

---

## Scenario 15 — Appearance, direction, and accessibility (US7)

1. Toggle dark mode on all six screens. **Observe**: no unreadable text, chips, or table borders.
2. Switch to Arabic. **Observe**: layout, alignment, and icons mirror; no untranslated keys such as
   `roles.list.title` leak to the screen.
3. Narrow to mobile width. **Observe**: both lists become **stacked cards**, not horizontally
   scrolling tables.
4. Keyboard only: Tab through a list and a form. **Observe**: visible focus everywhere, dialogs trap
   and restore focus, the active nav item exposes `aria-current`.

---

## Definition-of-done cross-check

- [ ] `/roles` and `/admins` registered with `permission` + breadcrumb data, lazily loaded, guarded
- [ ] Both services extend `CrudApiService`; every path and verb asserted against `admin-api.php`
- [ ] Lists: server-side pagination, filter bar, all five states (**no sorting** — see OPEN-1)
- [ ] Forms: 422 mapping incl. `en.name`, unsaved-changes guard, translatable role fields,
      multipart admin image via `_method=PUT`
- [ ] Destroy and deactivate behind confirm dialogs
- [ ] Every action gated by `*appHasPermission` with **generated** keys; none hand-written
- [ ] `permission_type` chips from the generated enum — int on read, string on write
- [ ] Admins export/import wired as **async** jobs; **no export button on Roles**
- [ ] Light + dark + RTL, mobile + desktop verified with screenshots
- [ ] Unit tests for both services; component tests for both lists and both forms
- [ ] `admin-dashboard-frontend-documentation/features/roles.md` and `admin-dashboard-frontend-documentation/features/admins.md` written
- [ ] No `X-Tenant-ID` anywhere
- [ ] Administration group visible only when at least one child is permitted
- [ ] `npm test`, `npm run build`, `npm run gen:types:check` pass
