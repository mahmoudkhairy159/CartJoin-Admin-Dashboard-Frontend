# Notifications — Ops

Admin notification operations: the platform inbox (list, detail, repair, delete), delivery
statistics, the broadcast composer, the operator's own `/me` inbox and the header bell.

Contract verified against source 2026-09-04, **re-verified during implementation 2026-09-05**
(route file, controller, both resources, all three form requests, the filter, the five enums and
`config/acl.php`). Two corrections to the earlier revision are marked **[corrected]** below.

## Backend contract (verified against source)

`Modules/Notification/routes/admin-api.php` — 12 routes under `/api/admin/v1`; `auth:admin-api`
on the group, permissions in the controller constructor (`NotificationController.php:44-48`):

| Verb   | Path                                  | Permission              |
| ------ | ------------------------------------- | ----------------------- |
| GET    | `/notifications`                      | `notifications.show`    |
| GET    | `/notifications/{id}`                 | `notifications.show`    |
| PUT    | `/notifications/{id}`                 | `notifications.update`  |
| DELETE | `/notifications/{id}`                 | `notifications.destroy` |
| POST   | `/notifications/{id}/mark-as-read`    | `notifications.update`  |
| POST   | `/notifications/{id}/resend`          | `notifications.resend`  |
| POST   | `/notifications/mark-all-as-read`     | `notifications.update`  |
| GET    | `/notifications/statistics/overview`  | `notifications.show`    |
| POST   | `/notifications/send-notification`    | `notifications.send`    |
| GET    | `/me/notifications`                   | — (auth only)           |
| POST   | `/me/notifications/{id}/mark-as-read` | — (auth only)           |
| POST   | `/me/notifications/mark-all-as-read`  | — (auth only)           |

Note the route names: `mark-all-as-read` (not `mark-all`), and the `/me/*` trio carries **no
permission gate at all** — any authenticated admin sees their own inbox.

## Pagination — C1 correction

- **The admin index collection uses `data[]`** (standard `data` + `pagination` block, plus an
  extra `has_more_pages` key) — the plan's C1 claim that `NotificationCollection` uses `items[]`
  applies **only to the Shared collection** backing `/me/notifications`, which emits
  `items[]` + full `pagination`. The `ApiClient` normalizer already handles both; the service spec
  asserts each against its own fixture.
- `per_page` read explicitly, default 15, on **both** `index` and `myIndex`.
- Filters (`NotificationFilter`, camelCase): `search`, `userId`, `userType`, `type` (single or
  array), `channel` (single/array), `status` (single/array), `readAt` (`'null'` / `'not_null'` /
  exact), `topicId`, `createdAtRange`, `isBroadcast`. **The index is hard-filtered to
  `channel = 'database'`** (constant, forced in the controller) — email/sms/fcm rows never appear
  in this list, by design.

### [corrected] `userType` is a PHP class name, not the int enum

`NotificationFilter::userType()` is a plain `where('user_type', $userType)`, and the `user_type`
column stores a **fully-qualified model class**. Two independent proofs in source:

- `Admin\NotificationController::index` compares `$filters['user_type']` to `User::class` before
  adding the tenant eager-loads;
- `MarkAllAsReadRequest` validates `user_type` with
  `Rule::in([User::class, TenantAdmin::class, Admin::class, VendorAdmin::class])` — the whitelist is
  the published spelling of those four values.

Sending `?userType=2` therefore matches nothing. The frontend keeps the generated int enum in the
URL and translates it to the class name once, at the wire edge
(`NOTIFICATION_USER_TYPE_CLASSES` + `notificationListParams`).

## Response shapes

`NotificationResource` (admin): `id`, `title` (locale-resolved), `message`, `type`, `channel`
(plain string: `database|email|sms|fcm`), `status` (plain string: `pending|sent|failed`),
`read_at`, `sent_at`, `created_at`, `updated_at`, `is_broadcast`, `target` (int 1–8) +
`target_label`, `user_type` (int 1–4), plus conditionals: `recipients_count` (broadcasts),
`translations[] {locale, title, message}`, `topic {id,key,name}`,
`user {…}` (single-recipient) **or** `users[] {…, user{…tenant?}}` (broadcast recipients).

- **`channel` and `status` are NOT enum classes** — no generated enums; the unions are hand-written
  in `models/notification.model.ts` and are the only hand-written unions in the feature.
- `NotificationType` is **string-backed** (`custom`, `customer_created`, …, `payment_received`,
  `system_update` — 12 cases); `NotificationTarget` / `NotificationUserType` are int-backed 1–8 /
  1–4. All three come from `@domain/enums/*`.
- **[corrected] `type` is an object, not a scalar.** The resource emits
  `{ value: <string enum value>, label: <int> }`, and `NotificationType::label()` is declared
  `: int` in the backend enum — the label is a meaningless integer. Only `value` is ever read;
  display copy comes from the frontend's own label map.
- `target_label` is a backend **translation key**, never rendered.
- `data` is **commented out** of the admin resource, so the platform detail page has no payload
  view. `/me/notifications` is the only shape that carries `data`.
- Quirk: `recipients_count` reads `$this->recipients_count ?? 0` while the query counts
  `users_count` — broadcast recipient counts routinely show 0. **LIM-OPEN-1** (see below).
- `/me/notifications` rows: `id, title, message, type` (plain string)`, channel, status, data,
is_read, read_at, sent_at, created_at, topic?`.
- **`GET /notifications/statistics/overview`** — flat, non-paginated:
  `{ total, sent, pending, failed, read, unread }` (ints).

## Writes

- **Broadcast composer** — `POST /notifications/send-notification` (`SendNotificationRequest`):
  `user_type` is `required|integer|in:1,2,3,4` and rides on **every** call; `user_ids[]` _narrows_
  that audience rather than replacing it. (The previous revision's "user_type **or** user_ids"
  wording was looser than the rules — omitting `user_type` is a 422, never a valid call.)
  `title`/`message` are nullable at request level because the controller can resolve them from
  `translations`; `channels[]` is `nullable|array|min:1` with the controller defaulting to
  `[database, fcm]`; `type`, `data`, `translations` optional.
  **No scheduling, no attachments, no recall.** Empty audience → 404 with `errors.user_type`;
  unknown id in `user_ids` → 404 with `errors.user_id`; a `user_type` outside 1–4 that survives
  validation → 400. Response reports `{user_type|user_ids, recipients_count, channels, title,
message, translations}`.
- **`POST /{id}/resend`** — no FormRequest, optional `locale` body. Only `failed`/`pending`
  notifications are resendable; wrong status → **422 with a raw exception message** (render it,
  don't parse it).
- **`PUT /{id}`** (`UpdateNotificationRequest`): `topic_id`, `type`, `channel`, `status`, `data`,
  `translations{title,message}`, every key `sometimes`. Update/destroy of a missing id → **400**
  here, not 404 — the controller null-checks the service result. Tolerate both.
- **`POST /mark-all-as-read`** (`MarkAllAsReadRequest`): `user_id` required, `user_type` optional
  but constrained to the four model class names. It marks **one recipient's** inbox, not the
  platform's.

## Realtime (D12 re-verified)

**Zero `ShouldBroadcast` events exist** repo-wide as of 2026-09-04. The polling
`NotificationTransport` remains the correct and only implementation; the Pusher swap is still
blocked on backend work, not frontend.

## Ops notes

Delivery is queued: `SendNotificationJob` on the `default` queue (tries 3, 120s timeout,
exponential backoff, per-channel queue overrides via `notification.channel_queues`). "Resend"
re-dispatches; a stuck `pending` row means the queue, not the API.

---

# Implementation

## Files

### Feature (`src/app/features/notifications/`)

| File                                                                      | Role                                                                                                                                            |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `notifications.permissions.ts`                                            | The five generated ACL keys; documents that `/me/*` has none.                                                                                   |
| `notifications.routes.ts`                                                 | 5 routes; `broadcast` and `inbox` declared above `:id`.                                                                                         |
| `notification-display.util.ts`                                            | Label maps (type/channel/status/target/user type), chip variant, `isResendable`, `notificationUserEntityType`, the two union guards.            |
| `models/notification.model.ts`                                            | `AdminNotification`, `MyNotification`, statistics, payload types, the hand-written `channel`/`status` unions, `NOTIFICATION_USER_TYPE_CLASSES`. |
| `models/notification-filters.model.ts`                                    | `NotificationFilters` + `NOTIFICATION_FILTER_SPEC`, page sizes, "nothing is sortable".                                                          |
| `services/notifications-api.service.ts`                                   | All 12 routes; extends `CrudApiService<AdminNotification>`.                                                                                     |
| `services/notification-query.util.ts`                                     | Wire-edge param building, incl. the `userType` → class-name mapping.                                                                            |
| `services/notification-transport.ts`                                      | `NotificationTransport` interface + `PollingNotificationTransport`.                                                                             |
| `pages/notification-list-view.ts`                                         | Table columns and filter definitions.                                                                                                           |
| `pages/notification-list/**`                                              | Platform inbox + KPI strip.                                                                                                                     |
| `pages/notification-detail/**`                                            | Detail with `app-detail-tabs`, four row actions.                                                                                                |
| `pages/notification-edit/**`                                              | `PUT /{id}` ops-repair form.                                                                                                                    |
| `pages/notification-broadcast/**` (+ `notification-broadcast-payload.ts`) | Composer.                                                                                                                                       |
| `pages/notification-inbox/**`                                             | `/me/notifications`.                                                                                                                            |

### Layout

| File                                                              | Role                                                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `src/app/layout/notification-bell/notification-bell.component.ts` | New. The real header bell.                                                                         |
| `src/app/layout/header/header.component.ts`                       | **Modified.** The hardcoded empty Tagus demo dropdown was replaced by `<app-notification-bell />`. |

### i18n

`admin-dashboard-frontend-documentation/.i18n-fragments/notifications.json` — the whole
`notifications.*` namespace in `en` and `ar`. **The catalogues themselves were not edited**; the
fragment must be merged into `public/i18n/{en,ar}.json` before `src/app/core/i18n/catalogue.spec.ts`
can pass. 141 referenced keys, exact en/ar parity, no Arabic value byte-identical to its English
counterpart (checked with the same rules the catalogue spec applies).

## Design decisions worth knowing

- **The list states its channel scope.** The index is pinned to `channel = 'database'`, so there is
  no channel filter (the control could not do anything) and a permanent note says email/SMS/push
  deliveries are not browsable here.
- **Statistics are KPI cards, not a table**, loaded independently of the list. A statistics failure
  hides the strip and leaves the table intact.
- **No `userId` / `topicId` filter controls.** Both are implemented server-side but neither has an
  honest picker: `user_id` is polymorphic across four models and there is no notification-topic
  admin resource. They remain URL-and-relationship-scope-only keys.
- **`createdAtRange`** is a `from, to` text control (the house pattern from Payments'
  `dateRange`), serialized as `createdAtRange[0]` / `createdAtRange[1]`.
- **Resend is hidden for non-`failed`/`pending` rows**, and a 422 renders the server's raw sentence
  verbatim in an inline banner — never a toast, never parsed, never reworded.
- **Delete/update 400s are treated as "already gone"** rather than as errors, because 400 is this
  controller's not-found.
- **The composer blocks empty copy.** `title`/`message` are nullable server-side, so an empty pair
  is a _successful_ request that delivers a blank notification; `hasDeliverableCopy()` requires
  either both fields or one complete translation entry.
- **The composer navigates away on success** — the send is queued and irreversible, so nothing
  resubmittable is left on screen.
- **`recipients_count` is rendered once**, on the detail Overview, beside permanent caveat copy.
  Nothing branches on it.
- **The bell and inbox carry no permission gate.** Gating them would hide an operator's own
  messages from them.

## Polling transport

`PollingNotificationTransport` (root-scoped) implements the plan's `NotificationTransport` seam
with polling only:

- 60 s interval; immediate fetch on start, on tab focus, and when the bell menu opens.
- **Pauses while `document.visibilityState === 'hidden'`** — clears the timer and cancels the
  in-flight request — and resumes with an immediate refresh. Started in a hidden tab it issues
  nothing at all.
- Every poll rides `SKIP_GLOBAL_LOADING` (the existing loading-interceptor opt-out), so the global
  progress bar never flashes for background work.
- `DestroyRef.onDestroy` stops the timer, drops the `visibilitychange` listener and unsubscribes.
- A failed poll is silent (`status = 'error'`) and the schedule keeps running.
- `unreadCount` is derived from the loaded rows, because no endpoint returns an unread total.

**No Pusher, no websocket, no `EventSource`** — there is nothing on the backend to connect to.

## Tagus screens ported from

| Element                                                                                                       | Tagus source                                                    |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Header bell button, `.menu-dropdown` / `.menu-header` / `.menu-body` / `.menu-footer`, per-row `.title` block | `/tagus/src/app/common/header/`                                 |
| Card shell, header + count                                                                                    | existing `app-entity-card` port (Tagus `.tagus-card`)           |
| Table, mobile stacked-card collapse                                                                           | existing `app-data-table` port (`/tagus/src/app/tables/`)       |
| KPI cards                                                                                                     | existing `app-stat-card` port (`/tagus/src/app/dashboard/`)     |
| Form fields, selects, checkboxes, radios                                                                      | `/tagus/src/app/forms/` via `_form.scss` tokens                 |
| Horizontal detail tabs                                                                                        | existing `app-detail-tabs` port (`/tagus/src/app/ui-kit/tabs/`) |
| Chips, dialogs, buttons                                                                                       | `/tagus/src/app/ui-kit/` via the shared components              |

No new palette, spacing scale or radius system was introduced; every colour is an existing
`--*Color` token or a value already used by the ported components. Motion is limited to hover and
`is-refreshing` opacity, and every transition is disabled under `prefers-reduced-motion`.

## Tests

`npx ng test --include "src/app/features/notifications/**/*.spec.ts"`

```
 Test Files  4 passed (4)
      Tests  60 passed (60)
   Duration  3.41s
```

(Note: `--filter` on this builder is a **test-name** regex, not a path filter; `--include` is the
path option.)

| Spec                                                                    | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services/notifications-api.service.spec.ts`                            | Every one of the 12 paths and verbs; full query serialization incl. the `userType` class-name mapping and `createdAtRange[0]/[1]`; that `channel` and sort params are never sent; that `/me` sends only paging; **both** pagination shapes against their own fixtures; no `X-Tenant-ID` on list/inbox/send; the `SKIP_GLOBAL_LOADING` opt-out on a background poll only; the raw 422 resend message; the 400-on-missing-id from update and destroy. |
| `services/notification-transport.spec.ts`                               | Immediate fetch + interval ticks; short page size; unread derivation; idempotent `start()`; **pause while hidden** and refresh on return; no first request in a hidden tab; `stop()` clearing timer, listener and in-flight request; injector destruction stopping the transport; a superseded poll not overwriting newer rows; silent failure with a recovering schedule; optimistic mark-as-read; mark-all with refetch-on-failure.               |
| `pages/notification-list/notification-list.component.spec.ts`           | URL→request round trip; page sizes and no sorting; the KPI strip and its graceful absence on failure; the in-app-channel note; the exact filter key set (no `channel`); the `notifications.send` gate on the CTA; resendable statuses; verbatim 422 rendering; 400-as-already-deleted; filtered-empty state.                                                                                                                                        |
| `pages/notification-broadcast/notification-broadcast.component.spec.ts` | Visible channel default; `user_type` always sent and `user_ids` only in specific mode; every client-side refusal (no recipients, no channels, no deliverable copy, half-filled translation, non-object `data`); 422 → control mapping; 404 rendered in-band for both empty audience and unknown id; recipient bookkeeping incl. reset on kind change and de-duplication; the vendor-admin picker fallback; the unsaved-changes contract.            |

Type checking: `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.spec.json --noEmit`
both clean for this feature.

## Visual verification actually performed

**None.** No dev server was started (the project forbids it unless asked, and other sessions were
holding the port). Light/dark, LTR/RTL, mobile/desktop, keyboard and reduced-motion behaviour were
implemented against the shared tokens and the existing ported components — `:host-context(body.dark-theme)`
overrides, logical properties (`inset-inline-*`, `margin-inline-*`, `text-align: start`), `bdi
dir="auto"` on every user-authored string, `dir="ltr"` on ids/dates/numbers, and a
`prefers-reduced-motion` block in every stylesheet — but **not confirmed in a browser**. That check
remains outstanding.

## Known backend limitations

- **LIM-OPEN-1 — `recipients_count` is wrong.** `NotificationResource` reads
  `$this->recipients_count ?? 0` while the repository counts `users_count`, so a broadcast usually
  reports 0. Backend fix: align the count key. Until then the figure is displayed only with an
  explicit caveat and nothing depends on it. The composer's success response carries the same
  figure, so it is not quoted back to the operator either.
- **LIM-2 — `NotificationType::label()` returns an `int`.** The `type.label` the resource ships is
  useless for display. Backend fix: return a translation key like every other enum.
- **LIM-3 — `target_label` is a raw translation key**, not text.
- **LIM-4 — `user_type` is a fully-qualified PHP class on the wire.** It leaks the backend's
  namespace layout into a query string and a validation whitelist. Backend fix: accept the
  `NotificationUserType` int (or a morph alias) on the filter, as `enforceMorphMap` would allow.
- **LIM-5 — no admin notification-topic resource.** `UpdateNotificationRequest` accepts
  `topic_id` with `exists:notification_topics,id`, but nothing publishes the topic list, so the
  edit form cannot offer the field.
- **LIM-6 — `VendorAdmin` has no `/list-dropdown` route**, unlike User, Admin and TenantAdmin. The
  composer falls back to manual id entry for that one recipient kind.
- **LIM-7 — no realtime.** Zero `ShouldBroadcast` events; Pusher is configured but never used.

## Open questions

- **OPEN-N1** — should `PUT /notifications/{id}` really allow editing `channel` and `status`? It
  lets an operator rewrite delivery history. The form warns that leaving `database` removes the row
  from the platform list, but the deeper question is whether the endpoint should exist at all.
- **OPEN-N2** — `POST /notifications/mark-all-as-read` requires a `user_id`, so there is no
  platform-wide "mark everything read". No screen currently calls it; the service method exists and
  is spec-covered for whenever a per-recipient inbox view lands.
- **OPEN-N3** — the notifications list is **not** registered in
  `src/app/features/relationships/related-detail-tabs.ts`. It could be, scoped by
  `{ userId, userType }` together (both ints, both accepted by `RELATED_LIST_SCOPE`); `userId`
  **alone** would be unsafe, since the column is polymorphic and customer #5 and admin #5 would
  merge. Left unregistered here to avoid colliding with concurrent work on that file — see the
  handover snippet in the implementation report.
- **OPEN-N4** — no export endpoint exists for notifications on this guard, so the list has no
  export control. Confirm that is intentional.

## Integration decisions (2026-09-05)

Recorded here because they were made when the feature was wired into the shell, not while it
was built in isolation.

- **`/notifications` is registered in `app.routes.ts` without `permissionGuard`** — the only
  feature area that is. The `inbox` child renders `GET /me/notifications`, which is absent from
  every `->only([...])` in `NotificationController`'s constructor and is therefore
  authenticated-only. Gating the parent on `notifications.show` would have hidden an operator's
  own messages from them whenever they lacked the platform-inbox key. The list, detail, edit and
  broadcast children each carry their own generated key, so nothing is left ungated that the
  backend gates.
- **`notification` is registered in `shared/utils/entity-destinations.ts`**, so a notification can
  be linked to by id from elsewhere, gated on `notifications.show`.
- **No notifications tab is registered in `relationships/related-detail-tabs.ts`.** A user's
  notifications must be scoped by **both** `userId` and `userType`: `notifications.user_type` is a
  polymorphic morph column, so a `userId`-only scope would merge customer #5 with admin #5 into
  one list. `RELATED_LIST_SCOPE` is typed `Record<string, number>` and cannot carry the
  fully-qualified class string the filter compares against, so the tab is deliberately absent
  rather than wired with an unsafe scope. Widening that scope type is the prerequisite —
  recorded as an open question, not worked around.

## Backend adjustment — 2026-09-10 design audit (closes NOTIF-OPEN-1 / LIM-OPEN-1)

`NotificationResource::recipients_count` now resolves `$this->recipients_count ?? $this->users_count ?? 0`,
so the index query's `withCount(['users'])` backs the figure whenever the persisted column is empty.
The caveat copy beside the count on the detail Overview can be relaxed once the change is deployed.
