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
 * `tenant_id` is a **legitimate request-body field on this surface** (plan
 * §5.1): `WalletAccountRepository::findByPublicId($tenantId, $publicId)`
 * resolves the account by `public_id` *within* that tenant, so the URL id alone
 * cannot identify it. A wrong pair is a **404**, never a 403. This has nothing
 * to do with the `X-Tenant-ID` header, which is never sent from this app.
 */
export interface WalletAccountStatusPayload {
  /** `required|integer|min:1`. */
  tenant_id: number;
  /** `required|string|max:64`. */
  reason_code: string;
  /** `nullable|string|max:2000`. */
  note?: string | null;
}

/** The `status` object `WalletReportingService::lifecycleAccount()` emits. */
export interface WalletAccountLifecycleStatus {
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
