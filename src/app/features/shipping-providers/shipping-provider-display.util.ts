import { I18nService } from '@core/i18n/i18n.service';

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
