import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { WalletReconciliationCaseType } from '@domain/enums/wallet-reconciliation-case-type';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';

/**
 * `Modules/Wallet` — the **platform-admin compliance** surface only: five
 * routes (`routes/admin-api.php`), three GETs and two POSTs. There is no
 * account list, no ledger browser, no hold list and no export on this guard;
 * those live on the tenant/vendor surfaces.
 *
 * **The module ships no admin API Resources.** `Admin\WalletController` hands
 * `WalletReportingService`'s raw arrays straight to `successResponse()`, so
 * every shape below is transcribed from the service, the model casts and the
 * `wallet_reconciliation_cases` migration rather than from a Resource class.
 * The types are therefore deliberately **defensive**: every nullable column is
 * optional, unknown keys are tolerated through an index signature, and no
 * consumer may `Object.keys()` a row to build a table.
 */

/**
 * `GET /wallet/overview` — `WalletReportingService::platformOverview()`.
 *
 * A **flat, non-paginated aggregate**: one object, no `data`/`items`, no
 * `pagination` and no `meta`. Narrowed by the snake_case `tenant_id` and
 * `currency_id` request params, which are read straight off the request rather
 * than through `EloquentFilter` — unlike the camelCase `tenantId` every list
 * filter in this dashboard uses.
 */
export interface WalletPlatformOverview {
  /**
   * `bcadd(SUM(balance), '0', 2)` — a **bcmath money string**, not a number.
   * CLAUDE.md hard rule 6: render verbatim, never `parseFloat` (and never sum
   * two of these in JavaScript).
   */
  total_posted_liability: string;
  /** `bcadd(SUM(held_balance), '0', 2)` — money string. */
  total_held: string;
  /** `bcsub(posted, held, 2)` — money string; can legitimately be negative. */
  total_available: string;
  /** `COUNT(wallet_accounts)` in scope — a plain integer. */
  total_accounts: number;
  /** Accounts at `WalletAccountStatus::FROZEN` — integer. */
  frozen_accounts: number;
  /** Accounts at `WalletAccountStatus::CLOSED` — integer. */
  closed_accounts: number;
  /** Reconciliation cases at OPEN **or** INVESTIGATING — integer. */
  open_cases: number;
  /** `now()->toIso8601String()` — the instant the aggregate was computed. */
  as_of: string;
  /** Tolerates columns added upstream without breaking the contract. */
  [key: string]: unknown;
}

/** Snake_case wire params for `GET /wallet/overview` (hand-rolled, not a filter). */
export interface WalletOverviewQuery {
  tenant_id?: number;
  currency_id?: number;
}

/**
 * Snake_case wire params for `GET /wallet/overview/insights`.
 *
 * `days` is validated `7..90` and `limit` `3..10` server-side; both are
 * optional and default to 30 / 5. Sending a value outside the range is a 422,
 * so the UI only ever offers values inside it.
 */
export interface WalletInsightsQuery extends WalletOverviewQuery {
  days?: number;
  limit?: number;
}

/**
 * One row of `data.by_currency` — the honest breakdown behind the overview's
 * three mixed-currency money tiles. Every amount is a bcmath string.
 */
export interface WalletCurrencyLiability {
  currency_id?: number | null;
  /** ISO 4217, from `currencies.code`. */
  currency_code?: string | null;
  posted_liability?: string | null;
  held_amount?: string | null;
  /** `posted - held`, computed with bcmath server-side. */
  available_liability?: string | null;
  accounts?: number | null;
  [key: string]: unknown;
}

/**
 * One row of `data.by_status`. The backend emits **every** case of
 * `WalletAccountStatus`, including the empty ones, so the list has a stable
 * order and always sums back to `total_accounts`.
 */
export interface WalletStatusBreakdownRow {
  /** Int-backed `WalletAccountStatus`; no label on the wire. */
  status?: WalletAccountStatus | number | null;
  accounts?: number | null;
  posted_liability?: string | null;
  held_amount?: string | null;
  [key: string]: unknown;
}

/**
 * One day of ledger movement. `bucket` is a plain **`YYYY-MM-DD` string** with
 * no zone: label it by slicing the string, never by constructing a `Date`,
 * which would shift the last bucket for any operator outside UTC.
 *
 * Gaps are filled server-side, so a window of `n` days always has `n` buckets.
 */
export interface WalletLedgerVolumeBucket {
  bucket?: string | null;
  credit_amount?: string | null;
  debit_amount?: string | null;
  credit_count?: number | null;
  debit_count?: number | null;
  [key: string]: unknown;
}

interface WalletLedgerVolumeTotals {
  credit_amount?: string | null;
  debit_amount?: string | null;
  credit_count?: number | null;
  debit_count?: number | null;
  /** `credits - debits`; may legitimately be negative. */
  net_amount?: string | null;
  [key: string]: unknown;
}

/** `data.ledger_volume` — the trailing window and its buckets. */
interface WalletLedgerVolume {
  days?: number | null;
  /** `YYYY-MM-DD`, inclusive. */
  from?: string | null;
  to?: string | null;
  buckets?: readonly WalletLedgerVolumeBucket[] | null;
  totals?: WalletLedgerVolumeTotals | null;
  [key: string]: unknown;
}

/**
 * `data.hold_pressure` — what is pressing on held funds. `overdue` is an
 * ACTIVE hold already past `expires_at`: the sweeper has not caught up and the
 * money is held against no live claim.
 */
export interface WalletHoldPressure {
  active_holds?: number | null;
  active_amount?: string | null;
  expiring_24h?: number | null;
  expiring_24h_amount?: string | null;
  overdue?: number | null;
  overdue_amount?: string | null;
  /** `wallet_adjustment_requests` at PENDING — a human decision is owed. */
  pending_adjustments?: number | null;
  pending_adjustment_amount?: string | null;
  [key: string]: unknown;
}

/**
 * One row of `data.top_balances`.
 *
 * **Carries no customer identity by design** — the query does not join
 * `users`. `public_id` (the UUID the compliance freeze endpoint takes) plus
 * tenant and currency is the whole identifier available on this surface, and
 * there is no admin account-detail route to link it to.
 */
export interface WalletTopBalanceRow {
  public_id?: string | null;
  tenant_id?: number | null;
  /** Resolved through the Tenant model's translated name; may be null. */
  tenant_name?: string | null;
  currency_code?: string | null;
  balance?: string | null;
  held_balance?: string | null;
  status?: WalletAccountStatus | number | null;
  [key: string]: unknown;
}

export interface WalletCaseSeverityBucket {
  severity?: WalletReconciliationSeverity | number | null;
  cases?: number | null;
  [key: string]: unknown;
}

interface WalletCaseTypeBucket {
  case_type?: WalletReconciliationCaseType | number | null;
  cases?: number | null;
  [key: string]: unknown;
}

/** `data.cases` — live cases (OPEN **or** INVESTIGATING) split two ways. */
interface WalletCaseBreakdown {
  by_severity?: readonly WalletCaseSeverityBucket[] | null;
  by_type?: readonly WalletCaseTypeBucket[] | null;
  /** Raw SQL datetime of the oldest live case, or null when the queue is clear. */
  oldest_detected_at?: string | null;
  [key: string]: unknown;
}

/**
 * `GET /wallet/overview/insights` — `WalletController::insights()`.
 *
 * **Additive to `overview`, on the same `wallet.overview.show` grant.** The two
 * are fetched independently so a deploy skew (or a slow ledger aggregate)
 * degrades one tile rather than the page. Cached server-side on the exact
 * scope, so `as_of` is the instant the figures were computed.
 */
export interface WalletPlatformInsights {
  by_currency?: readonly WalletCurrencyLiability[] | null;
  by_status?: readonly WalletStatusBreakdownRow[] | null;
  ledger_volume?: WalletLedgerVolume | null;
  hold_pressure?: WalletHoldPressure | null;
  top_balances?: readonly WalletTopBalanceRow[] | null;
  cases?: WalletCaseBreakdown | null;
  as_of?: string | null;
  [key: string]: unknown;
}

/**
 * One row of `GET /wallet/reconciliation-cases`, and the payload of
 * `GET /wallet/reconciliation-cases/{case}`.
 *
 * **Two producers, two shapes for the same record.**
 * - The list returns `$paginator->getCollection()->all()` — real
 *   `WalletReconciliationCase` models, so the model's casts apply: enum
 *   columns serialize as their **int** backing value, `evidence` arrives as a
 *   parsed **object/array**, and the timestamps as ISO-8601.
 * - The show route goes through `DB::table(...)->first()` and casts the
 *   `stdClass` to an array, so **no** casts apply: the enum columns are still
 *   ints, but `evidence` is a raw **JSON string** and the timestamps are raw
 *   SQL datetimes (`2026-09-04 11:22:33`, no offset).
 *
 * Consumers must tolerate both. Neither shape carries a `*_label`, so status,
 * severity and case type are mapped client-side from the generated enums.
 */
export interface WalletReconciliationCaseRow {
  account_public_id?: string | null;
  events?: Record<string, unknown>[];
  /** Internal auto-increment key. Not addressable — the routes take the UUID. */
  id?: number | null;
  /** **UUID** (`whereUuid('case')`). The only id valid in a link or route param. */
  public_id?: string | null;
  tenant_id?: number | null;
  /**
   * Internal `wallet_accounts.id`, **not** the account's `public_id`. The
   * freeze/unfreeze routes address an account by its UUID `public_id`, and no
   * endpoint on this guard translates one into the other — see
   * `admin-dashboard-frontend-documentation/features/wallet.md`.
   */
  wallet_account_id?: number | null;
  /** Int-backed; no label on the wire. */
  case_type?: WalletReconciliationCaseType | number | null;
  severity?: WalletReconciliationSeverity | number | null;
  status?: WalletReconciliationStatus | number | null;
  deduplication_key?: string | null;
  /** `DECIMAL(10,2)` — money string end-to-end, nullable. */
  expected_amount?: string | null;
  actual_amount?: string | null;
  difference_amount?: string | null;
  /**
   * `array` cast on the model, raw JSON **string** from the show route's
   * `DB::table()` path. Free-form either way — render generically through
   * `app-json-viewer`, never against a fixed schema.
   */
  evidence?: Record<string, unknown> | unknown[] | string | null;
  /**
   * Polymorphic assignee. The Wallet module does not call `enforceMorphMap`,
   * so this is the raw PHP FQCN (`Modules\Admin\App\Models\Admin`) and must be
   * reduced to a basename before it reaches the screen — `@shared/utils/actor-label`.
   */
  assigned_to_type?: string | null;
  assigned_to_id?: number | null;
  resolution_note?: string | null;
  compensating_ledger_entry_id?: number | null;
  detected_at?: string | null;
  last_detected_at?: string | null;
  resolved_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  /** Raw rows are coupled to the table: unknown columns must not break a page. */
  [key: string]: unknown;
}

/** `GET /wallet/reconciliation-cases/{case}` — the envelope's `data`. */
export interface WalletCaseShowResponse {
  case?: WalletReconciliationCaseRow | null;
}

/**
 * Body of `POST /wallet/accounts/{account}/freeze|unfreeze`
 * (`WalletAccountStatusRequest`).
 *
 * The case supplies the account UUID and the server resolves its tenant.
 */
export interface WalletAccountStatusPayload {
  /** `required|string|max:64`. */
  reason_code: string;
  /** `nullable|string|max:2000`. */
  note?: string | null;
}

/** The `status` object `WalletReportingService::lifecycleAccount()` emits. */
interface WalletAccountLifecycleStatus {
  value: WalletAccountStatus | number;
  /** PHP case name, e.g. `FROZEN`. */
  name: string;
  /** `WalletAccountStatus::label()` — a **translation key**, not display copy. */
  label: string;
}

/**
 * `POST .../freeze|unfreeze` response `data.account`. Deliberately narrow: the
 * lifecycle projection returns these five fields and nothing else, so it must
 * not be treated as a wallet-account row.
 */
export interface WalletAccountLifecycleResult {
  public_id?: string | null;
  status?: WalletAccountLifecycleStatus | null;
  frozen_at?: string | null;
  closing_at?: string | null;
  closed_at?: string | null;
  [key: string]: unknown;
}

/** `POST .../freeze|unfreeze` — the envelope's `data`. */
export interface WalletAccountLifecycleResponse {
  account?: WalletAccountLifecycleResult | null;
}

export interface WalletReconciliationRun {
  finding_count?: number;
  unowned_sources?: number;
  findings?: { public_id: string; case_type: number; evidence_hash: string; detected_at: string }[];
  public_id: string;
  status: number;
  scanned_accounts: number;
  mismatched_accounts: number;
  cursor?: number;
  last_account_id?: number;
  created_at: string;
  completed_at: string | null;
}
