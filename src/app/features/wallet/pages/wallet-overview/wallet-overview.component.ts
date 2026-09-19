import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ThemeService } from '@core/preferences/theme.service';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';
import {
  WalletCaseSeverityBucket,
  WalletCurrencyLiability,
  WalletHoldPressure,
  WalletLedgerVolumeBucket,
  WalletPlatformInsights,
  WalletPlatformOverview,
  WalletReconciliationCaseRow,
  WalletStatusBreakdownRow,
  WalletTopBalanceRow,
} from '@domain/models/wallet.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import {
  DashboardTileComponent,
  DashboardTileStatus,
} from '@features/dashboard/components/dashboard-tile/dashboard-tile.component';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ChartColorRole, chartColors } from '@shared/charts/chart-colors.util';
import {
  ChartAxisSeries,
  ChartComponent,
  ChartValueSeries,
} from '@shared/components/chart/chart.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { StatCardComponent, StatCardTone } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import {
  walletCaseSeverityLabels,
  walletCaseSeverityVariant,
  walletChipValue,
} from '../../wallet-display.util';
import {
  walletAccountStatusLabels,
  walletAccountStatusVariant,
  walletBucketLabel,
  walletCurrencyChartRole,
  walletSeverityChartRole,
} from '../../wallet-overview-display.util';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import { WalletApiService } from '../../services/wallet-api.service';

/** The three aggregates this screen composes, each with its own lifecycle. */
type WalletOverviewSource = 'overview' | 'insights' | 'recentCases';

/** The windows `WalletController::insights()` validates (`min:7 max:90`). */
export const WALLET_OVERVIEW_PERIODS = [7, 30, 90] as const;
export type WalletOverviewPeriod = (typeof WALLET_OVERVIEW_PERIODS)[number];
export const DEFAULT_WALLET_OVERVIEW_PERIOD: WalletOverviewPeriod = 30;

/** How many cases the "latest open" panel asks for — a glance, not a queue. */
const RECENT_CASE_LIMIT = 5;

/** One row of the "needs attention" panel. */
interface WalletAttentionRow {
  readonly id: string;
  readonly icon: string;
  readonly labelKey: string;
  readonly count: number;
  /** A money string when the row has an amount behind it; never parsed. */
  readonly amount: string | null;
  readonly tone: 'danger' | 'warning' | 'neutral';
  /** Absent when this surface has no screen to send the operator to. */
  readonly link: readonly string[] | null;
  readonly permission: PermissionKey | null;
}

/**
 * `/wallet/overview` — the platform liability screen.
 *
 * Composed from **two** aggregates plus one list, each fetched independently
 * and each owning its own `app-dashboard-tile` state, so a slow ledger
 * aggregate or a deploy skew costs one tile rather than the page:
 *
 * - `GET /wallet/overview` — the flat totals (`WalletPlatformOverview`).
 * - `GET /wallet/overview/insights` — the *shape* behind them: per-currency
 *   liability, the full account-status split, daily ledger volume, hold
 *   pressure, the largest balances and the live-case breakdown. Same
 *   `wallet.overview.show` grant, additive endpoint.
 * - `GET /wallet/reconciliation-cases?status=OPEN&per_page=5` — rendered only
 *   for an operator who also holds `wallet.reconciliation.show`.
 *
 * Contract consequences that shape the code:
 *
 * - **Scope params are snake_case** (`tenant_id`, `currency_id`, `days`,
 *   `limit`), read straight off the request rather than through an
 *   `EloquentFilter`. The URL keeps the dashboard-wide camelCase
 *   (`tenantId`, `currencyId`, `days`); the services translate at the wire
 *   edge, so the snake_case spelling never leaks into a shareable link.
 * - **Money is a string end-to-end** (CLAUDE.md hard rule 6). Every figure
 *   reaches the DOM byte-for-byte; nothing here parses, rounds or sums one.
 *   The only coercions are inside chart series — to *plot* a point, never to
 *   display or compare it — and they are confined to {@link ledgerSeries},
 *   {@link currencySeries} and {@link statusShare}, each marked at the call
 *   site, exactly as `dashboard.component.ts` does.
 * - **The money totals mix currencies** whenever more than one is in scope.
 *   Their semantics are deliberately unchanged; instead the per-currency
 *   breakdown makes the truth visible and the tiles carry a hint pointing at
 *   the currency filter.
 * - **`top_balances` carries no customer identity** — the query does not join
 *   `users`. There is also no admin account-detail route, so the table has no
 *   `rowLink`; `public_id` is the identifier, and it is what the compliance
 *   freeze endpoint takes.
 * - A 403 is toasted centrally and a failed aggregate is never a session
 *   error: nothing here signs the operator out (hard rules 3 and 4).
 */
@Component({
  selector: 'app-wallet-overview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonToggleModule,
    MatProgressBarModule,
    ChartComponent,
    DashboardTileComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntitySelectComponent,
    HasPermissionDirective,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-overview.component.html',
  styleUrl: './wallet-overview.component.scss',
})
export class WalletOverviewComponent {
  private readonly api = inject(WalletApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly theme = inject(ThemeService);

  private readonly loadRequest = new Subject<void>();

  readonly permissions = WALLET_PERMISSIONS;
  readonly periods = WALLET_OVERVIEW_PERIODS;

  // ------------------------------------------------------------------
  // Per-source lifecycle — one failure degrades one tile
  // ------------------------------------------------------------------

  readonly overviewStatus = signal<DashboardTileStatus>('loading');
  readonly insightsStatus = signal<DashboardTileStatus>('loading');
  readonly recentCasesStatus = signal<DashboardTileStatus>('loading');

  readonly overviewError = signal('errors.generic');
  readonly insightsError = signal('errors.generic');
  readonly recentCasesError = signal('errors.generic');

  readonly overview = signal<WalletPlatformOverview | null>(null);
  readonly insights = signal<WalletPlatformInsights | null>(null);
  readonly recentCases = signal<readonly WalletReconciliationCaseRow[]>([]);

  /** `true` while any of the three is still in flight — disables refresh. */
  readonly isLoading = computed(
    () =>
      this.overviewStatus() === 'loading' ||
      this.insightsStatus() === 'loading' ||
      this.recentCasesStatus() === 'loading',
  );

  // ------------------------------------------------------------------
  // Scope
  // ------------------------------------------------------------------

  readonly tenantControl = new FormControl<number | null>(null);
  readonly currencyControl = new FormControl<number | null>(null);

  readonly tenantId = signal<number | null>(null);
  readonly currencyId = signal<number | null>(null);
  readonly period = signal<WalletOverviewPeriod>(DEFAULT_WALLET_OVERVIEW_PERIOD);

  readonly isAllTenants = computed(() => this.tenantId() === null);
  readonly isScoped = computed(() => this.tenantId() !== null || this.currencyId() !== null);

  readonly tenantSource: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);
  readonly currencySource: EntitySelectSource = (query) =>
    this.currenciesApi.listDropdown(query.search);

  // ------------------------------------------------------------------
  // Flat totals
  // ------------------------------------------------------------------

  /**
   * `bcsub(posted, held, 2)` may legitimately be negative — an over-held
   * account set. Detected as a **string prefix**, never by parsing.
   */
  readonly availableTone = computed<StatCardTone>(() =>
    this.money('total_available').trim().startsWith('-') ? 'danger' : 'neutral',
  );

  readonly openCasesTone = computed<StatCardTone>(() =>
    this.rawCount('open_cases') > 0 ? 'danger' : 'neutral',
  );

  readonly hasOpenCases = computed(() => this.rawCount('open_cases') > 0);

  /**
   * `as_of` is moved into the page header: at this density the stamp belongs
   * beside the title, not buried under seven tiles. The overview's stamp wins,
   * falling back to the insights one when only that aggregate answered.
   */
  readonly asOf = computed(() => {
    const value = this.overview()?.as_of ?? this.insights()?.as_of;
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'medium', this.emptyValue())
      : this.emptyValue();
  });

  // ------------------------------------------------------------------
  // Insights slices
  // ------------------------------------------------------------------

  readonly byCurrency = computed<readonly WalletCurrencyLiability[]>(
    () => this.insights()?.by_currency ?? [],
  );

  readonly byStatus = computed<readonly WalletStatusBreakdownRow[]>(
    () => this.insights()?.by_status ?? [],
  );

  readonly ledgerBuckets = computed<readonly WalletLedgerVolumeBucket[]>(
    () => this.insights()?.ledger_volume?.buckets ?? [],
  );

  readonly holdPressure = computed<WalletHoldPressure>(
    () => this.insights()?.hold_pressure ?? {},
  );

  readonly topBalances = computed<readonly WalletTopBalanceRow[]>(
    () => this.insights()?.top_balances ?? [],
  );

  readonly severityBuckets = computed<readonly WalletCaseSeverityBucket[]>(() =>
    // An empty severity is still a bar's worth of information only when
    // something else is non-zero; a fully clear queue renders the empty state.
    (this.insights()?.cases?.by_severity ?? []).filter((bucket) => (bucket.cases ?? 0) > 0),
  );

  readonly oldestCaseAt = computed(() => {
    const value = this.insights()?.cases?.oldest_detected_at;
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'medium', this.emptyValue())
      : null;
  });

  /**
   * More than one currency in scope means the three money tiles are summing
   * incomparable units. Their semantics are left alone — narrowing them here
   * would silently change what an existing bookmark reports — and the tiles
   * instead carry a hint pointing at the currency filter, with the honest
   * per-currency split rendered below.
   */
  readonly isMixedCurrency = computed(() => this.byCurrency().length > 1);

  /** Total accounts across the status breakdown, for the share bars. */
  readonly statusTotal = computed(() =>
    this.byStatus().reduce((sum, row) => sum + (row.accounts ?? 0), 0),
  );

  // ------------------------------------------------------------------
  // Labels and variants (generated enums → translated copy)
  // ------------------------------------------------------------------

  readonly accountStatusLabels = translatedComputed(() => walletAccountStatusLabels(this.i18n));
  readonly caseSeverityLabels = translatedComputed(() => walletCaseSeverityLabels(this.i18n));
  readonly accountStatusVariant = walletAccountStatusVariant;
  readonly caseSeverityVariant = walletCaseSeverityVariant;
  readonly chipValue = walletChipValue;

  // ------------------------------------------------------------------
  // Charts
  // ------------------------------------------------------------------

  /**
   * Resolved palette for the HTML legend swatches beside the donut. The chart
   * itself takes semantic roles and resolves them inside `app-chart`; only the
   * swatches, which are ordinary DOM, need the hex. Recomputed when the
   * appearance flips so they follow the theme.
   */
  private readonly colors = computed(() => {
    void this.theme.state().appearance;
    return chartColors();
  });

  /**
   * Credit and debit volume per day.
   *
   * `Number(...)` here is the **one** permitted money coercion: it places a
   * point on a canvas and is never displayed, summed or compared. Every figure
   * the operator reads stays the backend's string.
   */
  readonly ledgerSeries = computed<ChartAxisSeries>(() => [
    {
      name: this.i18n.instant('wallet.overview.movement.credits'),
      type: 'column',
      data: this.ledgerBuckets().map((bucket) => Number(bucket.credit_amount ?? 0)),
    },
    {
      name: this.i18n.instant('wallet.overview.movement.debits'),
      type: 'column',
      data: this.ledgerBuckets().map((bucket) => Number(bucket.debit_amount ?? 0)),
    },
  ]);

  /**
   * Buckets are labelled by **slicing the `YYYY-MM-DD` string**, never by
   * constructing a `Date`: that would re-render UTC midnight in the operator's
   * zone and shift the last bucket a day for anyone west of UTC.
   */
  readonly ledgerCategories = computed(() =>
    this.ledgerBuckets().map((bucket) => walletBucketLabel(bucket.bucket)),
  );

  readonly ledgerColors: readonly ChartColorRole[] = ['positive', 'negative'];

  /** Per-currency posted liability. Same single permitted coercion. */
  readonly currencySeries = computed<ChartValueSeries>(() =>
    this.byCurrency().map((row) => Number(row.posted_liability ?? 0)),
  );

  readonly currencyLabels = computed(() =>
    this.byCurrency().map((row) => row.currency_code ?? `#${row.currency_id ?? ''}`),
  );

  readonly currencyRoles = computed<readonly ChartColorRole[]>(() =>
    this.byCurrency().map((_, index) => walletCurrencyChartRole(index)),
  );

  readonly currencySwatches = computed(() =>
    this.currencyRoles().map((role) => this.colors()[role]),
  );

  readonly severitySeries = computed<ChartAxisSeries>(() => [
    {
      name: this.i18n.instant('wallet.overview.severity.cases'),
      data: this.severityBuckets().map((bucket) => bucket.cases ?? 0),
    },
  ]);

  readonly severityCategories = computed(() =>
    this.severityBuckets().map(
      (bucket) => this.accountSafeLabel(this.caseSeverityLabels(), bucket.severity),
    ),
  );

  readonly severityRoles = computed<readonly ChartColorRole[]>(() =>
    this.severityBuckets().map((bucket) => walletSeverityChartRole(bucket.severity)),
  );

  // ------------------------------------------------------------------
  // Needs attention
  // ------------------------------------------------------------------

  /**
   * Always rendered, never conditional.
   *
   * The old screen hid its only drill-down whenever `open_cases` was zero —
   * that is, precisely when an operator most wants to see the clean zero
   * confirmed. Each row states its figure either way; only the destination is
   * permission-gated.
   */
  readonly attention = computed<readonly WalletAttentionRow[]>(() => {
    const holds = this.holdPressure();
    return [
      {
        id: 'open-cases',
        icon: 'ri-alarm-warning-line',
        labelKey: 'wallet.overview.attention.openCases',
        count: this.rawCount('open_cases'),
        amount: null,
        tone: this.rawCount('open_cases') > 0 ? 'danger' : 'neutral',
        link: this.casesLink,
        permission: this.permissions.reconciliation,
      },
      {
        id: 'overdue-holds',
        icon: 'ri-timer-flash-line',
        labelKey: 'wallet.overview.attention.overdueHolds',
        count: this.figureOf(holds.overdue),
        amount: this.moneyOf(holds.overdue_amount),
        tone: this.figureOf(holds.overdue) > 0 ? 'danger' : 'neutral',
        // No admin hold list exists on this guard, so the row reports and
        // stops rather than offering a link to a screen that is not there.
        link: null,
        permission: null,
      },
      {
        id: 'expiring-holds',
        icon: 'ri-hourglass-line',
        labelKey: 'wallet.overview.attention.expiringHolds',
        count: this.figureOf(holds.expiring_24h),
        amount: this.moneyOf(holds.expiring_24h_amount),
        tone: this.figureOf(holds.expiring_24h) > 0 ? 'warning' : 'neutral',
        link: null,
        permission: null,
      },
      {
        id: 'pending-adjustments',
        icon: 'ri-file-list-3-line',
        labelKey: 'wallet.overview.attention.pendingAdjustments',
        count: this.figureOf(holds.pending_adjustments),
        amount: this.moneyOf(holds.pending_adjustment_amount),
        tone: this.figureOf(holds.pending_adjustments) > 0 ? 'warning' : 'neutral',
        link: null,
        permission: null,
      },
    ];
  });

  // ------------------------------------------------------------------
  // Largest balances table
  // ------------------------------------------------------------------

  readonly topBalanceColumns = translatedComputed<readonly DataTableColumn<WalletTopBalanceRow>[]>(
    () => [
      {
        key: 'public_id',
        header: this.i18n.instant('wallet.overview.topBalances.columns.account'),
      },
      {
        key: 'tenant_name',
        header: this.i18n.instant('wallet.overview.topBalances.columns.tenant'),
        // The owning tenant is the one reference this row can resolve; the
        // account itself has no admin detail route.
        reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id ?? null }),
        cell: (row) => row.tenant_name ?? `#${row.tenant_id ?? ''}`,
      },
      {
        key: 'currency_code',
        header: this.i18n.instant('wallet.overview.topBalances.columns.currency'),
      },
      {
        key: 'balance',
        header: this.i18n.instant('wallet.overview.topBalances.columns.balance'),
        align: 'end',
      },
      {
        key: 'held_balance',
        header: this.i18n.instant('wallet.overview.topBalances.columns.held'),
        align: 'end',
      },
      {
        key: 'status',
        header: this.i18n.instant('wallet.overview.topBalances.columns.status'),
      },
    ],
  );

  readonly casesLink = ['/wallet', 'reconciliation-cases'];

  constructor() {
    // The scope lives in the URL so a narrowed aggregate is shareable and
    // survives reload (CLAUDE.md, "State and data patterns"). Params are the
    // dashboard-wide camelCase spelling; the snake_case the endpoints want is
    // applied by the service and never appears in a link.
    const params = this.route.snapshot.queryParamMap;
    const tenantId = positiveIntegerQueryValue(params.get('tenantId'));
    const currencyId = positiveIntegerQueryValue(params.get('currencyId'));
    const days = positiveIntegerQueryValue(params.get('days'));

    if (tenantId !== undefined) {
      this.tenantId.set(tenantId);
      this.tenantControl.setValue(tenantId, { emitEvent: false });
    }
    if (currencyId !== undefined) {
      this.currencyId.set(currencyId);
      this.currencyControl.setValue(currencyId, { emitEvent: false });
    }
    // A window the controller would 422 on is discarded rather than sent: a
    // tampered link degrades to the default, not to a failing tile.
    if (days !== undefined && (WALLET_OVERVIEW_PERIODS as readonly number[]).includes(days)) {
      this.period.set(days as WalletOverviewPeriod);
    }

    this.tenantControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.tenantId.set(value ?? null);
      this.syncUrl();
      this.loadRequest.next();
    });

    this.currencyControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.currencyId.set(value ?? null);
      this.syncUrl();
      this.loadRequest.next();
    });

    // Three independent subscriptions on one trigger: nothing is `forkJoin`ed,
    // so the slowest aggregate is never the deadline for the others.
    this.loadRequest
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetchOverview()),
        takeUntilDestroyed(),
      )
      .subscribe();

    this.loadRequest
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetchInsights()),
        takeUntilDestroyed(),
      )
      .subscribe();

    this.loadRequest
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetchRecentCases()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  // ------------------------------------------------------------------
  // Commands
  // ------------------------------------------------------------------

  /** Whole-screen refresh; every tile reloads independently. */
  retry(): void {
    this.loadRequest.next();
  }

  /** One tile's own retry, from its own inline error state. */
  retrySource(source: WalletOverviewSource): void {
    // Typed as `Observable<unknown>`: the three fetches emit different shapes
    // and the caller only needs the subscription, not the value.
    const fetch: Record<WalletOverviewSource, () => Observable<unknown>> = {
      overview: () => this.fetchOverview(),
      insights: () => this.fetchInsights(),
      recentCases: () => this.fetchRecentCases(),
    };

    fetch[source]().subscribe();
  }

  selectPeriod(period: WalletOverviewPeriod): void {
    if (period === this.period()) {
      return;
    }
    this.period.set(period);
    this.syncUrl();
    // Only the insights aggregate reads the window; the flat totals and the
    // case list are window-independent, so they are not refetched.
    this.fetchInsights().subscribe();
  }

  clearScope(): void {
    this.tenantControl.setValue(null);
    this.currencyControl.setValue(null);
  }

  // ------------------------------------------------------------------
  // Values
  // ------------------------------------------------------------------

  status(source: WalletOverviewSource): DashboardTileStatus {
    switch (source) {
      case 'overview':
        return this.overviewStatus();
      case 'insights':
        return this.insightsStatus();
      default:
        return this.recentCasesStatus();
    }
  }

  errorMessage(source: WalletOverviewSource): string {
    switch (source) {
      case 'overview':
        return this.overviewError();
      case 'insights':
        return this.insightsError();
      default:
        return this.recentCasesError();
    }
  }

  /**
   * A money figure, verbatim. Anything that is not a string — a null column, a
   * shape change upstream — renders the em-dash rather than `undefined`, and is
   * never coerced.
   */
  money(key: 'total_posted_liability' | 'total_held' | 'total_available'): string {
    const value = this.overview()?.[key];
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  /** Any money string from an insights slice, verbatim or the em-dash. */
  amount(value: string | null | undefined): string {
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  /** An integer counter, rendered as its own digits. */
  count(key: 'total_accounts' | 'frozen_accounts' | 'closed_accounts' | 'open_cases'): string {
    const value = this.overview()?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : this.emptyValue();
  }

  /** Any integer figure from an insights slice, rendered as digits. */
  figure(value: number | null | undefined): string {
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : this.emptyValue();
  }

  /** Credits over the selected window — a money string, verbatim. */
  creditedThisPeriod(): string {
    return this.amount(this.insights()?.ledger_volume?.totals?.credit_amount);
  }

  debitedThisPeriod(): string {
    return this.amount(this.insights()?.ledger_volume?.totals?.debit_amount);
  }

  /**
   * Share of accounts at a status, for the Tagus progress bar.
   *
   * Counts only — no money is routed through this. The floor of 2 keeps a
   * non-zero status from rendering as an invisible sliver.
   */
  statusShare(row: WalletStatusBreakdownRow): number {
    const total = this.statusTotal();
    const value = row.accounts ?? 0;
    if (total <= 0 || value <= 0) {
      return 0;
    }
    return Math.max(2, Math.round((value / total) * 100));
  }

  /** A case row's UUID route, or `null` when the row carries no public id. */
  caseLink(row: WalletReconciliationCaseRow): readonly string[] | null {
    return typeof row.public_id === 'string' && row.public_id
      ? [...this.casesLink, row.public_id]
      : null;
  }

  caseDetectedAt(row: WalletReconciliationCaseRow): string {
    const value = row.detected_at;
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'short', this.emptyValue())
      : this.emptyValue();
  }

  emptyValue(): string {
    return this.i18n.instant('wallet.emptyValue');
  }

  /** Destination-key gate for links rendered inside control flow. */
  can(permission: PermissionKey): boolean {
    return this.permissionService.hasAny(this.session.admin()?.role ?? null, permission);
  }

  // ------------------------------------------------------------------
  // Internals
  // ------------------------------------------------------------------

  private accountSafeLabel(labels: Record<number, string>, raw: unknown): string {
    const value = walletChipValue(raw);
    return value === null ? this.emptyValue() : (labels[value] ?? String(value));
  }

  private figureOf(value: number | null | undefined): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  }

  private moneyOf(value: string | null | undefined): string | null {
    return typeof value === 'string' && value !== '' ? value : null;
  }

  private rawCount(
    key: 'total_accounts' | 'frozen_accounts' | 'closed_accounts' | 'open_cases',
  ): number {
    const value = this.overview()?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      // `null` is Angular's documented "drop this param" value under `merge`;
      // clearing a picker must leave a clean URL, not `?tenantId=`.
      queryParams: {
        tenantId: this.tenantId(),
        currencyId: this.currencyId(),
        days: this.period() === DEFAULT_WALLET_OVERVIEW_PERIOD ? null : this.period(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /**
   * `undefined`, not `null`: `toQueryParams` drops the key entirely, so the
   * unscoped aggregate is requested with no `tenant_id=` parameter at all.
   */
  private scopeQuery() {
    return {
      tenant_id: this.tenantId() ?? undefined,
      currency_id: this.currencyId() ?? undefined,
    };
  }

  private fetchOverview() {
    this.overviewStatus.set('loading');

    return this.api.overview(this.scopeQuery()).pipe(
      tap((overview) => {
        this.overview.set(overview ?? null);
        this.overviewStatus.set('ready');
      }),
      catchError((error: ApiError) => {
        this.overviewError.set(error.message || 'errors.generic');
        this.overview.set(null);
        this.overviewStatus.set('error');
        return of(undefined);
      }),
    );
  }

  private fetchInsights() {
    this.insightsStatus.set('loading');

    return this.api
      .insights({ ...this.scopeQuery(), days: this.period(), limit: RECENT_CASE_LIMIT })
      .pipe(
        tap((insights) => {
          this.insights.set(insights ?? null);
          this.insightsStatus.set('ready');
        }),
        catchError((error: ApiError) => {
          this.insightsError.set(error.message || 'errors.generic');
          this.insights.set(null);
          this.insightsStatus.set('error');
          return of(undefined);
        }),
      );
  }

  /**
   * The queue is gated on `wallet.reconciliation.show`, a grant independent of
   * the overview's. An operator without it never issues the request at all —
   * the tile is hidden, not merely empty, so no 403 toast is provoked.
   *
   * Note the queue takes **no tenant filter**: `platformCases()` passes no
   * tenant key, so this panel is cross-tenant even when the rest of the screen
   * is narrowed. That asymmetry is the backend's, and the copy says so.
   */
  private fetchRecentCases() {
    if (!this.can(this.permissions.reconciliation)) {
      this.recentCasesStatus.set('hidden');
      this.recentCases.set([]);
      return of(undefined);
    }

    this.recentCasesStatus.set('loading');

    return this.api
      .listCases({ status: WalletReconciliationStatus.OPEN, per_page: RECENT_CASE_LIMIT })
      .pipe(
        tap((page) => {
          this.recentCases.set(page?.items ?? []);
          this.recentCasesStatus.set('ready');
        }),
        catchError((error: ApiError) => {
          this.recentCasesError.set(error.message || 'errors.generic');
          this.recentCases.set([]);
          this.recentCasesStatus.set('error');
          return of(undefined);
        }),
      );
  }
}
