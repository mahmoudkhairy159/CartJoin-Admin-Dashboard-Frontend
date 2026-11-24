import { I18nService } from '@core/i18n/i18n.service';
import { AuditLog } from '@domain/models/audit-log.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { resolveActorEntityType } from '@shared/utils/actor-label';
import { EntityType } from '@shared/utils/entity-destinations';

/**
 * `subject_type` and `causer_type` arrive as raw PHP fully-qualified class
 * names (`Modules\User\App\Models\User`) because the AuditLog module never
 * calls `enforceMorphMap`. Rendering one would leak the backend's namespace
 * layout, so **every** display path in this feature goes through the helpers
 * below — the same policy `shared/utils/actor-label.ts` applies to the
 * polymorphic actors on Orders and Refunds.
 *
 * Two distinct jobs, deliberately kept apart:
 *
 * 1. **Label** — always available. Any basename humanizes into readable text,
 *    so an unknown model still reads as "Product" rather than as a dead cell.
 * 2. **Destination** — only for the four kinds with an implemented, guarded
 *    detail route. `auditEntityType()` (via `resolveActorEntityType`) owns
 *    that mapping centrally; this file must never grow a second copy of it.
 */

/** `Modules\Admin\App\Models\Admin` → `Admin`; a bare `admin` → `admin`. */
function auditTypeBasename(type: string | null | undefined): string | null {
  if (!type) {
    return null;
  }
  const last = type.split('\\').pop()?.trim();
  return last ? last : null;
}

/** Normalizes `TenantAdmin`, `tenant_admin` and `tenant-admin` to one key. */
function auditTypeKey(type: string | null | undefined): string | null {
  const basename = auditTypeBasename(type);
  return basename
    ? basename
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/-/g, '_')
        .toLowerCase()
    : null;
}

/**
 * The detail route for a subject/causer, or `null` when the platform admin has
 * no implemented screen for that model. `app-entity-link` additionally hides
 * the anchor when the operator lacks the destination's own show permission, so
 * a non-null type here is a *candidate*, not a guarantee of a rendered link.
 */
export function auditTypeDestination(type: string | null | undefined): EntityType | null {
  return resolveActorEntityType(type);
}

/**
 * Readable text for a subject/causer kind. Recognised kinds get translated
 * copy under `auditLogs.entityTypes`; anything else humanizes its basename
 * (`SearchQueryLog` → "Search Query Log") so a model this dashboard does not
 * implement still reads as a noun instead of a namespace.
 */
export function auditTypeLabel(i18n: I18nService, type: string | null | undefined): string {
  const key = auditTypeKey(type);
  if (!key) {
    return i18n.instant('auditLogs.entityTypes.none');
  }

  const translationKey = `auditLogs.entityTypes.${key}`;
  const translated = i18n.instant(translationKey);
  // `instant()` echoes the key back when the catalogue has no entry; that is
  // the signal to fall back rather than print `auditLogs.entityTypes.product`.
  return translated === translationKey ? humanizeBasename(auditTypeBasename(type)) : translated;
}

/**
 * Quiet ID fallback — the best label the payload supports, because the resource
 * serializes the morph columns only and embeds no name for either side.
 */
export function auditTypeWithId(
  i18n: I18nService,
  type: string | null | undefined,
  id: number | null | undefined,
): string {
  if (!type && (id === null || id === undefined)) {
    return i18n.instant('auditLogs.entityTypes.none');
  }
  const label = auditTypeLabel(i18n, type);
  return id === null || id === undefined ? label : `${label} #${id}`;
}

/**
 * The row's headline text. `description` is `text NOT NULL`, but the Spatie
 * logger writes the event name into it, so a blank-after-trim value still
 * degrades to the event and finally to a neutral dash.
 */
export function auditDescriptionText(_i18n: I18nService, row: AuditLog): string {
  const description = row.description?.trim();
  return description && description !== row.event?.trim() ? description : '';
}

/**
 * A free-string `event` rendered as a chip needs a colour, and there is no
 * enum to switch on — so this classifies by the conventional Eloquent event
 * names and returns `'neutral'` for everything else. New logger values never
 * break; they simply read neutral.
 */
export function auditEventVariant(event: string | null | undefined): StatusChipVariant {
  switch (event?.trim().toLowerCase()) {
    case 'created':
      return 'success';
    case 'restored':
      // Undoing a delete: good, but visibly not the same event as a create.
      return 'info';
    case 'updated':
      return 'progress';
    case 'deleted':
      return 'danger';
    case 'force-deleted':
    case 'force_deleted':
      return 'caution';
    default:
      // Every logger-defined verb: the chip stays hera-blue rather than
      // guessing a polarity for a string we do not own.
      return 'neutral';
  }
}

/** `SearchQueryLog` → `Search Query Log`; `null` → the shared em dash. */
function humanizeBasename(basename: string | null): string {
  if (!basename) {
    return '—';
  }
  return basename
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Event names verified in the tenancy service and the conventional model audit events. */
export function auditEventLabel(i18n: I18nService, event: string | null | undefined): string {
  if (!event?.trim()) return i18n.instant('auditLogs.emptyValue');
  const key = `auditLogs.events.${event.trim().replace(/[.-]/g, '_')}`;
  const translated = i18n.instant(key);
  if (translated !== key) return translated;
  const words = event
    .trim()
    .split('.')
    .pop()!
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
