/**
 * `Modules/Search/App/resources/Admin/SearchQueryLog/SearchQueryLogResource.php`
 * — the complete field set. Five keys, no money, no enums, no labels.
 *
 * **There is no user attribution.** The table carries no user id (privacy by
 * omission), so a "searches by customer" view cannot be built from this data
 * and must not be designed as if it could.
 */
export interface SearchQueryLog {
  id: number;
  /** `foreignId('tenant_id')->constrained()` — never null. */
  tenant_id: number;
  /**
   * Raw shopper input. Render with Angular interpolation only (never
   * `innerHTML`) and wrap in `<bdi dir="auto">` so an Arabic query keeps its
   * bidi isolation inside an English table.
   */
  query: string;
  result_count: number;
  /**
   * The decoded `filters_json` column (`'filters_json' => 'array'`), so the
   * value is whatever the storefront search sent — untyped and free-form.
   * Render as tolerant key/value chips, never as a fixed field list.
   */
  filters: unknown;
  /** `UPDATED_AT = null` on the model — there is no `updated_at`. */
  created_at: string | null;
}
