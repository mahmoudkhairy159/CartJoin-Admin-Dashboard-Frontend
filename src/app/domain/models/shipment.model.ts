/**
 * `Modules/Shipping/App/resources/Admin/Shipment/ShipmentResource` — the
 * platform-admin projection of an outbound shipment (tenant/vendor →
 * customer). The surface is **read-only** (index + show only); every write
 * (create/update/append-event) lives on the tenant/vendor guards, so no
 * payload types live here
 * (`admin-dashboard-frontend-documentation/features/shipments.md`).
 *
 * **No money fields anywhere** on this surface.
 *
 * `status` is an **int-backed** enum on the wire (`@domain/enums/shipment-status`).
 *
 * SHIP-OPEN-2 (shipments.md): `indexWith()` eager-loads
 * `['tenant','shippingMethod','vendor','events']`, but `showWith()` is not
 * overridden and inherits the `BaseController` default (`['tenant']` only).
 * A **list** row therefore carries `shipping_method`/`vendor`/`events`; the
 * **show** payload does not — the four relation keys below are optional for
 * exactly that reason, not because the backend sometimes omits them at
 * random. Render each conditionally; never assume presence on either screen.
 */
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { ShippingMethodType } from '@domain/enums/shipping-method-type';

/**
 * `ShipmentEventResource`. Only ever present as `Shipment.events` (list rows
 * — `indexWith()`); absent on `show` (SHIP-OPEN-2). The relation arrives
 * pre-ordered by its default scope — sort client-side by `occurred_at`
 * before rendering, as with the order status timeline.
 */
export interface ShipmentEvent {
  id: number;
  shipment_id: number;
  tenant_id: number;
  status: ShipmentStatus;
  /** PHP label() output — a translation *key*, never rendered (CLAUDE.md). */
  status_label?: string | null;
  description: string | null;
  location: string | null;
  occurred_at: string | null;
  created_at: string | null;
}

export interface Shipment {
  id: number;
  tenant_id: number;
  order_id: number;
  vendor_id: number | null;
  status: ShipmentStatus;
  status_label?: string | null;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipping_method_id: number;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string | null;
  updated_at: string | null;

  /**
   * `whenLoaded('tenant')` — the only relation both `index` and `show` embed.
   * Never falls back to a `TenantLookup` workaround on this surface.
   */
  tenant?: { id: number; name: string };
  /** List rows only (SHIP-OPEN-2) — absent on `show`. */
  shipping_method?: {
    id: number;
    name: string;
    type: ShippingMethodType;
    type_label?: string | null;
  };
  /** List rows only (SHIP-OPEN-2) — absent on `show`. Nullable even when loaded. */
  vendor?: { id: number; name: string } | null;
  /** List rows only (SHIP-OPEN-2) — absent on `show`. */
  events?: readonly ShipmentEvent[];
}
