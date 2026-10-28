# Webhooks — Ops (oversight + platform kill-switch)

Cross-tenant view of tenant outbound webhooks and their deliveries, plus the platform-level
block/unblock kill-switch. There is **no single-webhook show** and **no admin replay** — manual
retry is tenant-only. Verified against source 2026-09-04.

## Backend contract (verified against source)

`Modules/Webhook/routes/admin-api.php` — five routes; `auth:admin-api` on the group,
permissions in the controller constructor:

| Verb | Path                                                     | Permission                | Purpose                             |
| ---- | -------------------------------------------------------- | ------------------------- | ----------------------------------- |
| GET  | `/api/admin/v1/webhooks`                                 | `webhook-deliveries.show` | Webhook registrations (all tenants) |
| GET  | `/api/admin/v1/webhooks/deliveries`                      | `webhook-deliveries.show` | Delivery queue across tenants       |
| GET  | `/api/admin/v1/webhooks/{webhook}/deliveries/{delivery}` | `webhook-deliveries.show` | One delivery + its attempts         |
| POST | `/api/admin/v1/webhooks/{webhook}/block`                 | `webhooks.block`          | Platform kill-switch on             |
| POST | `/api/admin/v1/webhooks/{webhook}/unblock`               | `webhooks.unblock`        | Platform kill-switch off            |

ACL (`config/acl.php`): exactly those three keys. `per_page` read (default 15) on both lists;
filters forwarded as the raw bag.

## Response shapes

**Webhook row** (`AdminWebhookResource`, extends the tenant resource): `id`, `tenant_id`, `url`,
`events` (string array — event names like `order.placed`, `payment.succeeded`; **no events enum
class**, tolerate unknown values), `is_active` (0/1), `is_blocked` (computed bool),
`block_reason`, `consecutive_failures`, `failure_started_at`, `disabled_at` (automatic
disablement — separate from block), `secret_last_rotated_at`, `last_triggered_at`,
`last_status_code`, timestamps. **The signing secret is never serialized** — nothing to reveal,
don't build a reveal affordance. Webhooks eager-load `tenant`.

**Delivery row** (`AdminWebhookDeliveryResource`): `id` — a **UUID `public_id`**, not an int,
`tenant_id`, `webhook_id`, `event_type`, `schema_version` (int), `occurred_at`, `payload`
(outbound JSON — renderable as-is), `status` — serialized as the **enum case NAME string**:
`PENDING | DELIVERED | FAILED | EXHAUSTED | CANCELLED` (int-backed enum, name on the wire),
`http_status_code`, `response_body`, `last_error`, `attempt_count`, `manual_replay_count`,
`next_retry_at`, `delivered_at`, `exhausted_at`, `created_at`. Show adds `attempts[]`:
`{ id, attempt_number, trigger` (`AUTOMATIC | MANUAL | TEST` name string), `requested_by_type/id`,
`http_status_code`, `response_body`, `error`, `started_at`, `completed_at` }.

## Filters

Webhooks: `search` (URL LIKE), `tenantId`, `isActive`, `event` (JSON-contains), `blocked`
(1/0 → whereNotNull/whereNull `blocked_at`), `disabled`, `dateRange`.
Deliveries: `search` (event_type LIKE), `status` (name string or int), `tenantId`,
`tenantWebhookId`, `eventType`, `deliveryId` (public_id), `dateRange`.

## Block / unblock

- `POST /webhooks/{webhook}/block` — body `{ reason }` required (max 500;
  `BlockWebhookRequest`, `tenant_id prohibited`). Sets `is_active=0`, stamps `blocked_at`,
  `blocked_by_admin_id`, `block_reason`. Unknown webhook → 404.
- `POST /webhooks/{webhook}/unblock` — **no body**. Clears the block stamps.
- **Block ≠ automatic disablement**: `disabled_at` (the failure back-stop) is separate state; an
  unblock does not clear it. Show both states distinctly — "platform-blocked" vs
  "auto-disabled after consecutive failures".
- There is **no replay/resend on admin**. If an operator wants a redelivery, point them to the
  tenant app; `manual_replay_count` on a delivery row proves the tenant already did it.

## Ops model (for the screen's copy)

`DeliverWebhookJob` runs on `default` with **tries=1** — job-level failure is final; the retry
ladder is policy-driven per attempt (jittered 1m/5m/30m/2h/12h) tracked in `attempts[]`.
`RetryFailedWebhookDeliveriesJob` sweeps on the `maintenance` queue every 5 minutes. So
`next_retry_at` in the past + status `FAILED` = exhausted or awaiting the sweeper, not a bug.

`documentation/modules/webhook.md` agrees on all five routes, the three keys, and the int-backed
statuses — no drift.

---

## Implementation (2026-09-05)

### Files

```
src/app/domain/models/webhook.model.ts       TenantWebhook, WebhookDelivery,
                                             WebhookDeliveryAttempt + the two
                                             hand-written NAME-string unions
src/app/features/webhooks/
  webhooks.permissions.ts                    the three ACL keys
  webhooks.routes.ts                         three lazy routes
  webhook-display.util.ts                    label maps, state derivation, isAwaitingRetrySweep()
  models/webhook-filters.model.ts            TenantWebhookFilter -> FilterSpec
  models/webhook-delivery-filters.model.ts   TenantWebhookDeliveryFilter -> FilterSpec
  services/webhook-query.util.ts             wire params for both lists
  services/webhooks-api.service.ts           the five endpoints
  components/webhook-block-dialog/           reason form + 422 field mapping
  pages/webhook-list-view.ts                 registration columns + filter definitions
  pages/webhook-delivery-list-view.ts        delivery columns + filter definitions
  pages/webhook-list/                        GET /webhooks
  pages/webhook-delivery-list/               GET /webhooks/deliveries
  pages/webhook-delivery-detail/             GET /webhooks/{webhook}/deliveries/{delivery}
```

### Screens

1. **Registrations** (`/webhooks`, gated on `webhook-deliveries.show`) — cross-tenant table with
   `search`, `tenantId` (entity picker), `isActive`, `blocked`, `disabled`, `event` (text,
   JSON-contains) and `dateRange` (a `from,to` text control serialized as
   `dateRange[0]`/`dateRange[1]`). Columns: id, tenant (`app-entity-link`), endpoint URL, event
   chips, **state**, `consecutive_failures`, `last_status_code`, `last_triggered_at`, actions.
   Row actions: deliveries link, block, unblock. **No detail route** — there is no
   single-webhook show endpoint.
2. **Deliveries** (`/webhooks/deliveries`) — filters `search`, `status` (case-name select),
   `tenantId`, `tenantWebhookId`, `eventType`, `deliveryId` (UUID), `dateRange`.
3. **Delivery detail** (`/webhooks/:webhookId/deliveries/:deliveryId`) — `app-detail-tabs` with
   **Overview**, **Attempts** (the `attempts[]` table: number, trigger, HTTP status, error,
   timings) and **Payload** (two `app-json-viewer` panels: the outbound `payload` and the
   `response_body`).

### Decisions worth keeping

- **The `status` and `trigger` unions are hand-written** in `@domain/models/webhook.model.ts`.
  Both PHP enums are int-backed but serialize `->name`, so the generated int-backed enums cannot
  parse the wire value. This is stated in the file, mirroring the existing precedent in
  `@domain/models/export-job.model.ts` (`ExportJobStatus`).
- **A delivery id is a UUID string** end to end — row, filter, link and request path. Nothing
  numeric-coerces it. Only `webhookId` goes through `numericRouteId`, because the route
  constrains that segment with `->whereNumber('webhook')`.
- **Two disabled states, two chips.** `webhookStates()` returns `blocked` and/or `auto-disabled`,
  falling back to `active`/`inactive`. They are never merged, and the unblock confirmation swaps
  to `webhooks.unblock.bodyAutoDisabled` when `disabled_at` is set — `unblockForAdmin()` clears
  only `blocked_at`, `blocked_by_admin_id` and `block_reason`: it does **not** restore
  `is_active` and does **not** clear `disabled_at`.
- **Block is a form dialog, unblock is a confirm.** `BlockWebhookRequest` requires `reason`
  (max 500) and prohibits `tenant_id`; unblock takes no body at all. Both write paths use
  `formWriteOptions()` so the screen owns the single failure message, and both refetch the list
  on success (entity lists are never cached).
- **`tenantWebhookId` is a validated numeric _string_.** The filter bar's text control only
  echoes strings back into its input, so parsing this key to a number would leave an empty box
  over an active filter. `positiveIntegerTextQueryValue` validates it as an integer and keeps the
  string form.
- **Retry-due copy.** `isAwaitingRetrySweep()` flags a `FAILED` row whose `next_retry_at` has
  passed. `DeliverWebhookJob` has `tries = 1`, the ladder is per-attempt (jittered
  1m/5m/30m/2h/12h) and `RetryFailedWebhookDeliveriesJob` sweeps every five minutes — so this
  renders as a quiet note, never as an error state.

### Tagus screens ported

| Need            | Source                                                                                                                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Both list pages | the Refunds/Payments port of `/tagus/src/app/tables/**` + `styles/_tables.scss` (card, compact `.tagus-mat-table`, mobile `.tagus-table-cards`, paginator)                                      |
| Filter toolbar  | shared `app-filter-bar` (Tagus card-header search plus the `.monthMenu`-style popover)                                                                                                          |
| Delivery detail | the Refunds detail port — `app-detail-page` / `app-detail-header` / `app-detail-tabs` over Tagus `mat-card.tagus-card`, `entity-detail__facts`, plain `.tagus-mat-table` for the attempts table |
| Block dialog    | Tagus `.create-dialog-box` via `styles/_forms.scss`, the same recipe as the wallet lifecycle dialog; the destructive submit uses `--dangerColor` exactly as `app-confirm-dialog` does           |
| Chips           | `app-status-chip` (Tagus `.badge` / `.delivered` / `.outOfStock`)                                                                                                                               |

No new palette, radius, shadow or type scale was introduced. Motion is limited to the existing
hover/focus treatment on actionable icons, with a `prefers-reduced-motion` block.

### Backend limitations surfaced in the UI

| Limitation                                    | How the UI handles it                                                                                                                                                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **No single-webhook show**                    | No detail route and no row link to one. A row's navigations are its owning tenant and its own delivery queue.                                                                                                      |
| **No admin replay/resend**                    | No control anywhere. The deliveries list carries a standing note and the detail Attempts tab explains that redelivery is tenant-side, reporting `manual_replay_count`. Tests assert the affordance does not exist. |
| **Secret never serialized**                   | No reveal affordance. Only `secret_last_rotated_at` exists in the payload, and it is not presented as a secret.                                                                                                    |
| **Unblock does not re-enable**                | The confirm copy says the webhook stays inactive until the tenant re-enables it, and names the separate automatic disablement when it applies.                                                                     |
| **No webhook `list-dropdown`**                | `tenantWebhookId` is a text filter, not an entity picker.                                                                                                                                                          |
| **Registrations gated on the deliveries key** | There is no `webhooks.show` key; the routes use `webhook-deliveries.show`, as the controller does.                                                                                                                 |

### Tests

```
npx ng test --include "src/app/features/webhooks/**/*.spec.ts"

 Test Files  4 passed (4)
      Tests  40 passed (40)
   Duration  7.23s
```

- `services/webhooks-api.service.spec.ts` — all five paths and verbs; `dateRange` as a
  two-element query array; no sort params; the delivery detail composes both ids; the UUID
  survives as a string; block sends exactly `{ reason }`; unblock sends a null body; 404 / 422 /
  403 mapped through `mapHttpError`; `X-Tenant-ID` absent on every route.
- `pages/webhook-list/webhook-list.component.spec.ts` — URL round trip, page sizes, no sortable
  columns, unknown event values still render, blocked vs auto-disabled chips (both, either,
  neither), block/unblock permission gating in both directions, confirm-then-unblock with a
  refetch, the auto-disabled confirmation copy, and the absence of any replay or secret
  affordance.
- `pages/webhook-delivery-list/webhook-delivery-list.component.spec.ts` — the UUID kept whole,
  the two-id detail link, `tenantWebhookId` scope read from the URL, the retry-due note instead
  of an error, and no replay control.
- `pages/webhook-delivery-detail/webhook-delivery-detail.component.spec.ts` — both ids sent,
  attempts ordered oldest-first with NAME-string trigger labels, the three tabs starting at
  Overview, the payload/response bindings, the retry-due note, 404 rendering not-found, a
  non-numeric webhook id rendering not-found without an API call, and no replay/secret
  affordance.

Note: `ng test` with no `--include` currently fails to build for reasons outside this feature —
several other in-flight features have spec files that are not in the TypeScript program. The
scoped command above is what was run.

### Visual verification

**Not performed.** No dev server was started (the project forbids it unless explicitly asked),
so light/dark, LTR/RTL and mobile/desktop rendering has **not** been observed in a browser. The
SCSS is a port of the already-verified Refunds/Payments and wallet-dialog styles, uses only
existing tokens, declares `:host-context(body.dark-theme)` overrides, uses logical properties
throughout, and includes a `prefers-reduced-motion` block — but that is reasoning, not
observation.

### Open questions

- **WH-OPEN-1** — no `webhooks.show`: an operator cannot see one registration's full record
  (including `failure_started_at` and `secret_last_rotated_at`) except as a list row. A read-only
  admin show route would remove the guesswork. Recorded rather than faked.
- **WH-OPEN-2** — `AdminWebhookResource` emits `tenant_id` only, although `queryForAdmin()`
  eager-loads `tenant`. Tenant names come from the cached `TenantLookup`; embedding
  `tenant:id,name` would make the list self-describing.
- **WH-OPEN-3** — the delivery list carries no webhook URL, so the queue cannot show which
  endpoint a row targets without a second lookup. `webhook.url` is eager-loaded server-side but
  never serialized.
- **WH-OPEN-4** — there is no admin-visible catalogue endpoint for event names
  (`WebhookEventCatalog` is a support class, not an API), so the `event` filter is free text.
