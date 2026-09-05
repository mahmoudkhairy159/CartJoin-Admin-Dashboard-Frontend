import { I18nService } from '@core/i18n/i18n.service';
import { GIFT_CARD_DIFFERENCE_CODES } from '@domain/models/gift-card.model';

/**
 * Translated copy for the four reconciliation difference codes
 * (`GiftCardReconciliationService::describe()`).
 *
 * These are **not** an enum — the backend pushes plain strings into
 * `differences[]`, so there is no generated map to import and nothing to
 * regenerate. Deliberately keyed off the const tuple in the domain model so the
 * map cannot silently drift from the codes the model declares.
 */
export function giftCardDifferenceLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    GIFT_CARD_DIFFERENCE_CODES.map((code) => [
      code,
      i18n.instant(`giftCards.reconciliation.differences.${code}`),
    ]),
  );
}

/**
 * Label for one code, degrading to the raw code when the backend adds a fifth
 * one. A report row must never disappear or blow up because this frontend has
 * not caught up — an unknown code is still a finding an operator needs to see.
 */
export function giftCardDifferenceLabel(labels: Record<string, string>, code: string): string {
  return labels[code] ?? code;
}
