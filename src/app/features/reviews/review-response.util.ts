import { I18nService } from '@core/i18n/i18n.service';
import { EntityType } from '@shared/utils/entity-destinations';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';

/**
 * `ReviewResponseResource` emits `replier_type` verbatim
 * (`ReviewResponseResource.php:17`). The Review module never calls
 * `enforceMorphMap`, so that value is the raw stored morph string — which may
 * be a fully-qualified PHP class name (`Modules\TenantAdmin\App\Models\TenantAdmin`).
 * Such a string must never reach the screen: it leaks the backend's namespace
 * layout. Both helpers below go through the shared `actor-label` normalizer,
 * which handles the FQCN, `TenantAdmin`, `tenant_admin` and `tenant-admin`
 * spellings identically.
 */

/**
 * A readable "Tenant admin #12" for a reply's author, or a neutral
 * "Unknown responder" for a morph kind this build does not recognise — never
 * the raw type string, and never an empty cell.
 */
export function actorLabelText(
  i18n: I18nService,
  type: string | null | undefined,
  id: number | null | undefined,
): string {
  const key = actorLabelKey(type, 'reviews.actors');
  const kind = key ? i18n.instant(key) : i18n.instant('reviews.actors.unknown');
  return id ? `${kind} #${id}` : kind;
}

/** Kept as the page-facing name; see {@link actorLabelText}. */
export const actorTypeLabel = actorLabelText;

/**
 * `null` whenever the morph kind has no implemented, independently guarded
 * detail route — the template then renders plain text instead of an anchor.
 * `app-entity-link` additionally drops the anchor when the operator lacks the
 * destination's show permission.
 */
export function responderDestination(type: string | null | undefined): EntityType | null {
  return resolveActorEntityType(type);
}
