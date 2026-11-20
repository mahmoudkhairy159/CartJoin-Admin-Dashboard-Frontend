/**
 * Display grouping for a backend money string (`DECIMAL(10,2)` serialised by
 * bcmath, e.g. `"98765432.10"` → `"98,765,432.10"`).
 *
 * Money is a string end-to-end: the integer part is grouped as text, never
 * through `Number`/`parseFloat`, so no value loses precision or gains a
 * rounding artefact. Digits stay Latin with comma separators in both
 * languages (money renders inside `<bdi dir="ltr" class="app-money">`), which
 * matches the vendor and tenant dashboards. Anything that is not a plain
 * decimal — an empty placeholder, a value already carrying a currency code —
 * is returned unchanged so callers can pass whatever the API produced.
 */
const PLAIN_DECIMAL = /^(-?)(\d+)(\.\d+)?$/;

export function formatMoney(value: string): string {
  const match = PLAIN_DECIMAL.exec(value.trim());
  if (!match) return value;
  const [, sign, whole, fraction = ''] = match;
  return `${sign}${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${fraction}`;
}

/**
 * Money-cell suffix (`"499.00 EGP"`): joins a DECIMAL amount with the
 * currency **code** the payload actually carries. There is deliberately no
 * fallback — a missing code renders the bare amount, because guessing an id,
 * a display name or a hardcoded code would put a wrong currency next to real
 * money (billing-audit brief item 6). A blank amount stays blank.
 */
export function withCurrencyCode(
  amount: string | null | undefined,
  code: string | null | undefined,
): string {
  if (amount === null || amount === undefined) return '';
  const trimmed = code?.trim() ?? '';
  return trimmed ? `${amount} ${trimmed}` : amount;
}
