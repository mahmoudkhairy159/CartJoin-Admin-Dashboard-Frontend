# Shipments — Commerce oversight

> **Status: SHIPPED.** Verified against source 2026-09-05. `SHIP-OPEN-1` (the missing
> `adminPermission` middleware alias that 500'd every request) is **resolved** —
> `ShipmentController.php:23` now uses the standard `permission:shipments.show` alias. The
> platform-admin list + detail screens are built at `src/app/features/shipments/`.

## Scope

Platform-admin **read-only cross-tenant oversight** of shipments: a list and a detail view, both
`GET`. No create, no update, no tracking-event append, no export — every shipment write lives on
the tenant and vendor surfaces. Planned as one of the Commerce-oversight screens
(`frontend-implementation-plan.md` §3.4, Phase 11 — Layer 8 `Shipping`), listed in §10 as
"Shipments — 2 — index, show".

Source: `Modules/Shipping/routes/admin-api.php`,
`Modules/Shipping/App/Http/Controllers/Admin/ShipmentController.php`,
`Modules/Shipping/App/resources/Admin/Shipment/ShipmentResource.php`,
`Modules/Shipping/App/Filters/ShipmentFilter.php`, `Modules/Shipping/config/acl.php`,
`Modules/Shipping/App/Enums/ShipmentStatus.php`.

## Endpoints

Base: `/api/admin/v1` · Guard: `auth:admin-api` (route group, `admin-api.php:14`) · permission in
the **controller constructor** (`ShipmentController.php:23`).

| Operation    | Method | Path                  | Permission        | Frontend method |
| ------------ | ------ | --------------------- | ----------------- | --------------- |
| List shipments | `GET` | `/shipments`         | `shipments.show`  | `list(query)`   |
| Show shipment  | `GET` | `/shipments/{id}`    | `shipments.show`  | `show(id)`      |

- ACL carries exactly one key: `shipments.show` (`config/acl.php`). No export, no dropdown.
- `per_page` is honoured via `BaseController::handleIndex` — **default 10**, not 15
  (`BaseController.php:176`). Sorting: `sortBy`/`sortDirection` accepted, whitelist
  `id, created_at, updated_at` only.
- Unknown id → **404** (BaseController's `handleNotFoundException` maps the
  `basemodule::app.not-found` exception correctly — this surface does **not** share the Orders
  500 quirk).

## Response shape

`ShipmentResource` (`resources/Admin/Shipment/ShipmentResource.php`):

```jsonc
{
  "id": 301, "tenant_id": 4, "order_id": 9001, "vendor_id": 7,
  "status": 5,                        // ShipmentStatus — INT-backed
  "status_label": "In Transit",       // localized via Accept-Language
  "carrier": "Aramex", "tracking_number": "…", "tracking_url": "https://…",
  "shipping_method_id": 2,
  "shipped_at": "…", "delivered_at": null,
  // whenLoaded relations:
  "tenant":         { "id": 4, "name": "…" },
  "shipping_method": { "id": 2, "name": "…", "type": 1, "type_label": "Flat Rate" },
  "vendor":         { "id": 7, "name": "…" },          // nullable
  "events": [ /* ShipmentEventResource[]: id, shipment_id, tenant_id, status, status_label,
                  description, location, occurred_at, created_at */ ],
  "created_at": "…", "updated_at": "…"
}
```

- **Index eager-loads `['tenant','shippingMethod','vendor','events']`; show does NOT override the
  base default `['tenant']`** (`BaseController.php:124-127`) — the detail payload is *thinner*
  than the list row: no `shipping_method`, no `vendor`, no `events`. Do not build the detail
  timeline from `show`; hydrate it from the list row or flag `SHIP-OPEN-2`.
- **No money fields anywhere** on this surface — nothing to format as currency.
- `ShipmentStatus` (int): 1 pending, 2 picked, 3 packed, 4 dispatched, 5 in_transit, 6 delivered,
  7 returned. `ShippingMethodType` (int): 1 flat_rate, 2 weight_based, 3 free, 4 pickup.

## Filters

Controller whitelist = the BaseController default (`$request->only(['search','status','tenantId',
…'])`) → `ShipmentFilter` implements `search` (carrier/tracking LIKE), `status`, `tenantId`,
`orderId`, `vendorId`, `dateRange` — but **only `search`, `status`, `tenantId` survive the
whitelist on admin**. `orderId`/`vendorId`/`dateRange` exist in the filter class yet are
unreachable here (**SHIP-OPEN-4**); unknown whitelist keys (`blocked`, `verified`, …) match no
filter method and are silently ignored. Exactly three filter controls are rendered (`search`,
`status`, `tenantId`); an order-detail→shipments or vendor-detail→shipments related tab via
`?orderId=`/`?vendorId=` is **not possible on this surface** until the backend whitelists them —
only the tenant-detail→shipments tab is wired (`related-detail-tabs.ts`).

## Constraints

1. ~~**BLOCKER — the `adminPermission` middleware alias does not exist.**~~ **Resolved
   2026-09-05.** The constructor previously called
   `$this->middleware('adminPermission:shipments.show')` (`ShipmentController.php:23`), but
   `bootstrap/app.php:57` registers only `permission` → `CheckPermission`; no `adminPermission`
   alias existed anywhere, so both endpoints 500'd for every caller. The constructor now calls
   `$this->middleware('permission:shipments.show')->only(['index', 'show'])` — verified in-repo.
   (**SHIP-OPEN-1**, resolved)
2. **Show is thinner than index** (see shape above) — inverted from the usual contract. Treat as
   a backend gap (**SHIP-OPEN-2**); until fixed, the detail screen should take its
   method/vendor/events data from the list row it navigated from, with `show` used only for the
   scalar fields.
3. **The `events` timeline arrives pre-ordered by the relation default** — sort client-side by
   `occurred_at` before rendering, as with the order status timeline (`orders.md`).
4. Read-only, `X-Tenant-ID` never sent, `?tenantId=` narrows, and the owning-tenant column is
   satisfied properly here — `tenant` **is** eager-loaded and serialized with `{id, name}`
   (unlike Orders, which needs the client-side dropdown workaround).

## Error Handling

| Status | Where | Rendering |
| ------ | ----- | --------- |
| 404 | unknown id on show | Not-found state (never a logout) |
| 403 | missing `shipments.show` | Toast + `/forbidden`; never log out |
| 500 | unexpected server error | Generic error state with retry — this surface does **not** share the Orders/Payments 500-for-missing-id quirk, so a 500 is never treated as not-found |

## Known Limitations and Open Questions

- ~~**SHIP-OPEN-1**~~ — **resolved 2026-09-05**: `adminPermission` alias replaced with the
  standard `permission:shipments.show` (Constraint 1).
- **SHIP-OPEN-2** — `showWith()` not overridden: detail omits `shipping_method`, `vendor`,
  `events` that `index` already loads. The detail screen (`shipment-detail.component.ts`) renders
  each of the three conditionally and never fakes them from a stale list row.
- **SHIP-OPEN-4** — `orderId`/`vendorId`/`dateRange` filters are dead on admin (whitelist) —
  order→shipments and vendor→shipments drill-downs need a one-word backend whitelist addition
  (`ShipmentController::indexFilters()` override). Only the tenant→shipments related tab is wired.
- `documentation/modules/shipping.md:138-139` documents only the index route and lists ACL keys
  (`shipping.shipments.show`, `shipping.export`) that do not exist; the code above is
  authoritative.
