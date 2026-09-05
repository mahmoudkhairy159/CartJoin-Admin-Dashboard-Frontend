import { I18nService } from '@core/i18n/i18n.service';
import { UserGroup } from '@domain/models/user-group.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Boolean chip copy. **This module declares no enums at all**, so there is no
 * generated label map to import: `is_default` is a plain `(bool)` cast in
 * `Admin\UserGroup\UserGroupResource`. The shared `status.active` /
 * `status.inactive` copy is reused rather than inventing a second vocabulary
 * for the same two states (CLAUDE.md: enums are generated, booleans are not
 * enums).
 */
export function userGroupDefaultLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('userGroups.default.yes'),
    0: i18n.instant('userGroups.default.no'),
  };
}

/** `0 | 1` is exactly what `status-chip` derives its polarity from. */
export function booleanChipValue(value: boolean | null | undefined): 0 | 1 {
  return value ? 1 : 0;
}

/**
 * The default group is the tenant's fallback pricing audience — meaningful,
 * but not a "good/bad" state, so it stays neutral rather than borrowing the
 * green/pink active/inactive polarity.
 */
export function userGroupDefaultVariant(value: boolean | null | undefined): StatusChipVariant {
  return value ? 'success' : 'neutral';
}

/**
 * `tenant` is embedded as `{id, name}` on **both** index and show
 * (`indexWith()`/`showWith()` return `['tenant']` and the Admin resource
 * serializes the object), so the embedded name is the primary source here.
 * The lookup/`#id` fallbacks only cover a `whenLoaded` elision.
 */
export function userGroupTenantName(
  record: UserGroup,
  lookupName: string | undefined,
): string {
  return record.tenant?.name?.trim() || lookupName?.trim() || `#${record.tenant_id}`;
}
