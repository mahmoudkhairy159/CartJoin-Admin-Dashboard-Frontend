import { EntityType } from '@shared/utils/entity-destinations';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';

/**
 * `status_history[]` and `notes[]` bypass the Resource layer, so their
 * polymorphic `*_type` columns are serialized raw. `OrderServiceProvider`
 * registers a morph map containing **only** `'order' => Order::class` and does
 * not call `enforceMorphMap`, so the actor classes are **not** aliased: the
 * value on the wire is a PHP fully-qualified class name such as
 * `Modules\Admin\App\Models\Admin`.
 *
 * Thin, order-scoped wrappers over the shared `@shared/utils/actor-label`
 * resolver, which other polymorphic-actor payloads (e.g. Refunds' status
 * history) reuse under their own i18n namespace.
 */
export function orderActorEntityType(type: string | null | undefined): EntityType | null {
  return resolveActorEntityType(type);
}

export function orderActorLabelKey(type: string | null | undefined): string | null {
  return actorLabelKey(type, 'orders.actors');
}
