import { EntityType } from '@shared/utils/entity-destinations';

/**
 * `status_history[]` and `notes[]` bypass the Resource layer, so their
 * polymorphic `*_type` columns are serialized raw. `OrderServiceProvider`
 * registers a morph map containing **only** `'order' => Order::class` and does
 * not call `enforceMorphMap`, so the actor classes are **not** aliased: the
 * value on the wire is a PHP fully-qualified class name such as
 * `Modules\Admin\App\Models\Admin`.
 *
 * That string must never reach the screen — it leaks the backend's namespace
 * layout. These helpers reduce it to a class basename first, which also makes
 * them correct if the backend later enforces a snake_case morph map (the shape
 * `shared/utils/entity-destinations#auditEntityType` already handles for
 * Resource-serialized actors).
 */
function actorBasename(type: string | null | undefined): string | null {
  if (!type) {
    return null;
  }
  // Handles both `Modules\Admin\App\Models\Admin` and a bare `Admin`/`admin`.
  const last = type.split('\\').pop()?.trim();
  return last ? last : null;
}

/** Normalizes `TenantAdmin`, `tenant_admin` and `tenant-admin` to one key. */
function actorKey(type: string | null | undefined): string | null {
  const basename = actorBasename(type);
  return basename
    ? basename
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/-/g, '_')
        .toLowerCase()
    : null;
}

/** The four actor kinds with an implemented, independently guarded detail route. */
export function orderActorEntityType(type: string | null | undefined): EntityType | null {
  switch (actorKey(type)) {
    case 'admin':
      return 'admin';
    case 'tenant_admin':
      return 'tenant-admin';
    case 'vendor_admin':
      return 'vendor-admin';
    case 'user':
      return 'user';
    default:
      return null;
  }
}

/**
 * i18n key for a known actor kind, or `null` for an unrecognised one — the
 * caller then falls back to a neutral "unknown actor" string rather than
 * echoing the class name.
 */
export function orderActorLabelKey(type: string | null | undefined): string | null {
  const key = actorKey(type);
  return key && ['admin', 'tenant_admin', 'vendor_admin', 'user'].includes(key)
    ? `orders.actors.${key}`
    : null;
}
