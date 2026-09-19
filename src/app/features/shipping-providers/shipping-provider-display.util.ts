import { I18nService } from '@core/i18n/i18n.service';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * `status`/`supports_labels`/`supports_tracking` are plain `0|1` tinyints —
 * `Modules/ShippingProvider` has no `App/Enums` directory, so there is no
 * generated map to import (CLAUDE.md hard rule 7 only forbids hand-writing a
 * value codegen *could* produce; nothing exists here for it to produce).
 */
export function shippingProviderStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('shippingProviders.status.active'),
    0: i18n.instant('shippingProviders.status.inactive'),
  };
}

export function shippingProviderBooleanLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('shippingProviders.boolean.yes'),
    0: i18n.instant('shippingProviders.boolean.no'),
  };
}

/**
 * Chip polarity for `supports_labels` / `supports_tracking`.
 *
 * `status-chip`'s default derivation reads `0` as the rose `danger` tone,
 * which is wrong here: a carrier that simply does not issue labels is not in
 * an error state, it just has a narrower feature set. `muted` (gray) says
 * "capability absent" without the alarm.
 */
export function shippingProviderCapabilityVariant(
  supported: 0 | 1 | boolean | null | undefined,
): StatusChipVariant {
  return supported === 1 || supported === true ? 'success' : 'muted';
}
