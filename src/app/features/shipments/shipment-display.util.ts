import { ShipmentStatus } from '@domain/enums/shipment-status';
import { ShippingMethodType } from '@domain/enums/shipping-method-type';
import { Shipment } from '@domain/models/shipment.model';
import { I18nService } from '@core/i18n/i18n.service';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';
import { EntityType } from '@shared/utils/entity-destinations';

/**
 * Chip label maps built from the **generated** int-backed enums. The
 * backend's `*_label` fields already come back localized, so these maps
 * exist only for the filter bar and `status-chip`'s `labelMap`, matching
 * `return-display.util.ts`.
 */
export function shipmentStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [ShipmentStatus.PENDING]: i18n.instant('shipments.status.pending'),
    [ShipmentStatus.PICKED]: i18n.instant('shipments.status.picked'),
    [ShipmentStatus.PACKED]: i18n.instant('shipments.status.packed'),
    [ShipmentStatus.DISPATCHED]: i18n.instant('shipments.status.dispatched'),
    [ShipmentStatus.IN_TRANSIT]: i18n.instant('shipments.status.inTransit'),
    [ShipmentStatus.DELIVERED]: i18n.instant('shipments.status.delivered'),
    [ShipmentStatus.RETURNED]: i18n.instant('shipments.status.returned'),
  };
}

export function shippingMethodTypeLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [ShippingMethodType.FLAT_RATE]: i18n.instant('shipments.methodType.flatRate'),
    [ShippingMethodType.WEIGHT_BASED]: i18n.instant('shipments.methodType.weightBased'),
    [ShippingMethodType.FREE]: i18n.instant('shipments.methodType.free'),
    [ShippingMethodType.PICKUP]: i18n.instant('shipments.methodType.pickup'),
  };
}

/**
 * `status-chip` polarity: delivered reads as the resolved-good outcome,
 * returned (a shipment that came back to the warehouse) is orange — a
 * reversal, not a failure — and the five in-flight stages each get their own
 * tone so the timeline reads as a progression: amber (pending) → violet
 * (picked) → gray (packed, sitting on the dock) → cobalt (dispatched) → sky
 * (in transit) → green.
 */
export function shipmentStatusVariant(
  status: Shipment['status'] | null | undefined,
): StatusChipVariant {
  switch (status) {
    case ShipmentStatus.PENDING:
      return 'warning';
    case ShipmentStatus.PICKED:
      return 'progress';
    case ShipmentStatus.PACKED:
      return 'muted';
    case ShipmentStatus.DISPATCHED:
      return 'neutral';
    case ShipmentStatus.IN_TRANSIT:
      return 'info';
    case ShipmentStatus.DELIVERED:
      return 'success';
    case ShipmentStatus.RETURNED:
      return 'caution';
    default:
      return 'neutral';
  }
}

/**
 * `shipments.created_by_type` is a polymorphic actor column serialized raw —
 * `ShippingServiceProvider` registers no morph map, so the value on the wire
 * is a PHP fully-qualified class name (`Modules\Admin\App\Models\Admin`).
 * That string must never reach the screen, so these thin wrappers reduce it
 * through the shared resolver under the `shipments.actors` namespace, exactly
 * as `features/orders/pages/order-actors.ts` does for the order timeline.
 */
export function shipmentActorEntityType(type: string | null | undefined): EntityType | null {
  return resolveActorEntityType(type);
}

export function shipmentActorLabelKey(type: string | null | undefined): string | null {
  return actorLabelKey(type, 'shipments.actors');
}

/**
 * `ISO code` + `DECIMAL(10,2) string`, joined with a thin space. **Pure string
 * concatenation** — money on this surface (the embedded order's totals and a
 * carrier rate quote) is a string end-to-end and is never routed through a JS
 * number (CLAUDE.md hard rule 6). Falls back to the bare amount when the code
 * is unknown, and returns `null` when there is no amount at all.
 */
export function shipmentMoney(
  amount: string | null | undefined,
  currencyCode: string | null | undefined,
): string | null {
  if (amount === null || amount === undefined || amount === '') {
    return null;
  }
  return currencyCode ? `${currencyCode}\u2009${amount}` : amount;
}
