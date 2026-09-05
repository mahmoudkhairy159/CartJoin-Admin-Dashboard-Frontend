/**
 * Gift Cards — platform-admin read-only aggregates.
 *
 * `Modules/GiftCard/App/Http/Controllers/Admin/GiftCardController.php` has three
 * zero-argument methods and **no request object at all**, so none of these
 * payloads is filtered, paged or sorted server-side. Each shape below is the
 * literal array the corresponding service method builds — there is no
 * `JsonResource` on this surface, so field names come from the PHP array keys.
 *
 * `GiftCardStatus` exists as a generated enum but **no enum value is serialized
 * here** (`lifecycle_status` is only used inside the SQL `WHERE`), so nothing in
 * this file references it.
 */

/**
 * One row of `GET /gift-card-overview`
 * (`GiftCardLiabilityService::overview()`), a raw query-builder row:
 *
 * ```php
 * ->selectRaw('tenant_id, currency_id, COUNT(*) cards, SUM(current_balance) liability')
 * ->whereNull('legacy_quarantined_at')
 * ->whereIn('lifecycle_status', self::outstandingValues())
 * ->groupBy('tenant_id', 'currency_id')
 * ```
 *
 * So the report already excludes quarantined and non-outstanding cards.
 */
export interface GiftCardLiabilityRow {
  tenant_id: number;
  /** Bare id — resolve the display name through `CurrencyLookup`. */
  currency_id: number;
  /** `COUNT(*)` — a card count, not money. */
  cards: number;
  /**
   * `SUM(current_balance)` over a `DECIMAL(10,2)` column: a **money string**.
   * Render it verbatim; never `parseFloat` it, and never add rows together
   * (they are grouped per currency, so a cross-row total is meaningless anyway).
   */
  liability: string;
}

/**
 * The four machine codes `GiftCardReconciliationService::describe()` can push
 * into `differences`. Kept as a const tuple so the label map is exhaustive, but
 * `GiftCardReconciliationRow.differences` is deliberately typed `string[]`: an
 * unrecognised code must degrade to a readable fallback, not break the screen.
 */
export const GIFT_CARD_DIFFERENCE_CODES = [
  'cached_balance_diverges_from_ledger',
  'active_reservations_exceed_balance',
  'redemption_ledger_diverges_from_order_allocation',
  'restoration_ledger_diverges_from_order_allocation',
] as const;

export type GiftCardDifferenceCode = (typeof GIFT_CARD_DIFFERENCE_CODES)[number];

/**
 * One row of `GET /gift-card-reconciliation`
 * (`GiftCardService::platformReconciliation()` → per tenant
 * `GiftCardReconciliationService::forTenant()`), hand-built per card.
 *
 * Every balance field passes through `bcadd($amount, '0', 2)` — a 2dp **money
 * string** in every case, including the counts-looking ones. `masked_code` is
 * all the card identity this surface ever exposes: there is no reveal endpoint,
 * by design.
 */
export interface GiftCardReconciliationRow {
  tenant_id: number;
  public_id: string;
  /** Masked by design. There is no endpoint that returns the raw code. */
  masked_code: string;
  currency_id: number;
  cached_balance: string;
  ledger_balance: string;
  active_reserved: string;
  redeemed_ledger: string;
  redeemed_allocated: string;
  restored_ledger: string;
  restored_allocated: string;
  /**
   * Machine codes; see {@link GIFT_CARD_DIFFERENCE_CODES}. Typed wide on
   * purpose so a code added backend-side renders as itself instead of throwing.
   * An empty array means the card reconciles cleanly.
   */
  differences: string[];
}

/**
 * `GET /gift-card-security-alerts` (`GiftCardService::securityAlerts()`).
 *
 * Not an alert *list* — there is no per-alert record on this surface. The two
 * numbers **are** the alert:
 *
 * - `quarantined_cards` — `COUNT` of cards with `legacy_quarantined_at` set.
 * - `raw_code_fields_pending_cleanup` — `Schema::hasColumn('gift_cards', 'code')`,
 *   i.e. the legacy plaintext-code column still exists in the schema.
 */
export interface GiftCardSecurityAlerts {
  quarantined_cards: number;
  raw_code_fields_pending_cleanup: boolean;
}
