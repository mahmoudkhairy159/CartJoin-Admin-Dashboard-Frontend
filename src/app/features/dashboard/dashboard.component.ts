import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { FlatNavLink, flattenNavLinks } from '@layout/navigation/nav-tree.utils';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { SkeletonComponent } from '@shared/components/skeleton/skeleton.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { DASHBOARD_PERMISSIONS } from './dashboard.permissions';
import {
  DASHBOARD_WIDGET_KEYS,
  DASHBOARD_WIDGET_PERIODS,
  DEFAULT_DASHBOARD_WIDGET_PERIOD,
  DashboardWidget,
  DashboardWidgetCounter,
  DashboardWidgetKey,
  DashboardWidgetPeriod,
} from './models/dashboard-widget.model';
import { DashboardWidgetsApiService } from './services/dashboard-widgets-api.service';

interface DashboardSignal {
  readonly icon: string;
  readonly label: string;
  readonly value: string;
  readonly translateValue?: boolean;
}

/**
 * Per-tile lifecycle. Every widget owns its own instance, so one slow or
 * failing call never blocks or breaks the other three.
 *
 * - `loading` — the tile's own skeleton.
 * - `ready` — `available: true`, data rendered.
 * - `unavailable` — `available: false`, an **in-band** state, not an error.
 * - `hidden` — a **404**: the server-side key registry no longer lists this
 *   key. Degrade to nothing at all, never a crashed dashboard
 *   (`dashboard-widgets.md`, constraint 5).
 * - `error` — anything else: the tile's own inline error and retry.
 */
type DashboardWidgetStatus = 'loading' | 'ready' | 'unavailable' | 'hidden' | 'error';

interface DashboardWidgetState {
  readonly status: DashboardWidgetStatus;
  readonly widget: DashboardWidget | null;
  readonly errorMessage: string;
}

const QUICK_LINK_LIMIT = 8;

const SHELL_SIGNAL = { icon: 'ri-dashboard-2-line', label: 'page.dashboard.signals.shell' } as const;
const MODULES_SIGNAL = { icon: 'ri-apps-2-line', label: 'page.dashboard.signals.modules' } as const;
const GUARD_SIGNAL = { icon: 'ri-shield-check-line', label: 'page.dashboard.signals.guard' } as const;

const INITIAL_STATE: DashboardWidgetState = {
  status: 'loading',
  widget: null,
  errorMessage: 'errors.generic',
};

/** Icon per counter, so the overview grid and the narrow tiles agree visually. */
const COUNTER_ICONS: Record<DashboardWidgetCounter, string> = {
  orders: 'ri-shopping-bag-3-line',
  tenants: 'ri-community-line',
  vendors: 'ri-store-2-line',
  failed_payments: 'ri-bank-card-line',
  pending_vendor_approvals: 'ri-user-follow-line',
  open_support_tickets: 'ri-customer-service-2-line',
};

/**
 * The landing screen: the four dashboard widgets over the pre-existing
 * permission-filtered quick links.
 *
 * The widget layer follows `Modules/Dashboard/` exactly (see
 * `models/dashboard-widget.model.ts` for the source references):
 *
 * - **Four hardcoded keys.** There is no key-registry endpoint, so
 *   `DASHBOARD_WIDGET_KEYS` mirrors `DashboardService::KEYS['admin-api']`.
 * - **Four parallel GETs, four independent states.** One `switchMap`-free
 *   subscription per key; nothing is zipped or `forkJoin`-ed, because a
 *   combinator would make the slowest widget the deadline for all four and a
 *   single failure would take the screen down.
 * - **`revenue` is a bcmath money string** and reaches the DOM byte-for-byte
 *   (CLAUDE.md hard rule 6). No `parseFloat`, no locale number formatting.
 *   The six counters are integers, rendered through `String(...)`.
 * - **No auto-refresh.** The server caches for `cache_ttl_seconds` (300), so a
 *   poll faster than the TTL would only re-serve the same cached bytes behind
 *   a spinner. Refresh is manual and opts out of the global loading bar.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    MatButtonToggleModule,
    MatCardModule,
    TranslatePipe,
    ErrorStateComponent,
    HasPermissionDirective,
    SkeletonComponent,
    StatCardComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly api = inject(DashboardWidgetsApiService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly permissionKeys = DASHBOARD_PERMISSIONS;
  protected readonly widgetKeys = DASHBOARD_WIDGET_KEYS;
  protected readonly periods = DASHBOARD_WIDGET_PERIODS;

  /**
   * The overview counters that carry no drill-down, rendered in one loop. The
   * three that *do* drill down are laid out individually so each can be gated
   * on its own destination permission.
   */
  protected readonly plainOverviewCounters: readonly DashboardWidgetCounter[] = [
    'orders',
    'tenants',
    'vendors',
  ];

  /**
   * Client-side and constrained to the three backend values. Kept in a signal
   * rather than the URL: the landing screen is not a filtered list view, and
   * `today` is the controller's own default, so there is nothing to share.
   */
  protected readonly period = signal<DashboardWidgetPeriod>(DEFAULT_DASHBOARD_WIDGET_PERIOD);

  private readonly states = signal<Record<DashboardWidgetKey, DashboardWidgetState>>(
    initialStates(),
  );

  /** True while any tile is still in flight — drives the refresh button only. */
  protected readonly isLoading = computed(() =>
    DASHBOARD_WIDGET_KEYS.some((key) => this.states()[key].status === 'loading'),
  );

  /**
   * Whether the widget section is worth rendering at all. Every key 404-ing
   * (a registry change) leaves nothing to show, and the quick links below
   * remain the whole screen rather than a heading over an empty grid.
   */
  protected readonly hasVisibleWidgets = computed(() =>
    DASHBOARD_WIDGET_KEYS.some((key) => this.states()[key].status !== 'hidden'),
  );

  protected readonly quickLinks = computed(() =>
    flattenNavLinks(NAV_ITEMS)
      .filter((link) => link.route !== '/dashboard')
      .filter((link) => this.canSee(link))
      .slice(0, QUICK_LINK_LIMIT),
  );

  protected readonly signals = computed<readonly DashboardSignal[]>(() => [
    {
      ...SHELL_SIGNAL,
      value: 'page.dashboard.signals.ready',
      translateValue: true,
    },
    {
      ...MODULES_SIGNAL,
      value: String(this.quickLinks().length),
    },
    {
      ...GUARD_SIGNAL,
      value: 'admin-api',
    },
  ]);

  constructor() {
    this.loadAll();
  }

  protected state(key: DashboardWidgetKey): DashboardWidgetState {
    return this.states()[key];
  }

  /** `mat-button-toggle` hands back the raw value; the union keeps it honest. */
  protected selectPeriod(period: DashboardWidgetPeriod): void {
    if (period === this.period()) {
      return;
    }

    this.period.set(period);
    this.loadAll();
  }

  /** Whole-screen refresh, in the background — see the class doc on the TTL. */
  protected refreshAll(): void {
    this.loadAll({ background: true });
  }

  /** A single tile's own retry, from its own inline error state. */
  protected retry(key: DashboardWidgetKey): void {
    this.load(key, { background: true });
  }

  /**
   * `revenue`, verbatim. A non-string — a missing key, an upstream shape
   * change — renders the em-dash placeholder rather than `undefined`, and is
   * never coerced through a number.
   */
  protected revenue(key: DashboardWidgetKey): string {
    const value = this.state(key).widget?.data.revenue;
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  /** An integer counter, rendered as its own digits. */
  protected counter(key: DashboardWidgetKey, metric: DashboardWidgetCounter): string {
    const value = this.rawCounter(key, metric);
    return value === null ? this.emptyValue() : String(value);
  }

  /** Whether a drill-down is worth offering: a zero counter leads nowhere. */
  protected hasCounter(key: DashboardWidgetKey, metric: DashboardWidgetCounter): boolean {
    return (this.rawCounter(key, metric) ?? 0) > 0;
  }

  protected counterIcon(metric: DashboardWidgetCounter): string {
    return COUNTER_ICONS[metric];
  }

  /** `generated_at` is an ISO-8601 UTC timestamp; render it in the local zone. */
  protected generatedAt(key: DashboardWidgetKey): string {
    const value = this.state(key).widget?.generated_at;
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'short', this.emptyValue())
      : this.emptyValue();
  }

  protected emptyValue(): string {
    return this.i18n.instant('page.dashboard.widgets.emptyValue');
  }

  /**
   * `/payments?status=failed` — a plain client-side link. `status` is the
   * payment list's own URL filter and `failed` comes from the **generated**
   * `PaymentPaymentStatus` enum, never a hand-written literal.
   */
  protected readonly paymentsLink = ['/payments'];
  protected readonly paymentsQuery = { status: PaymentPaymentStatus.FAILED };

  /**
   * The tenant-vendors screen, narrowed to the pending approvals the counter
   * is actually counting. `status` is that list's positive-integer URL filter;
   * the value is the generated `TenantVendorStatus.PENDING`.
   */
  protected readonly tenantVendorsLink = ['/tenant-vendors'];
  protected readonly tenantVendorsQuery = { status: TenantVendorStatus.PENDING };

  /**
   * A literal path: the `/support-tickets` route is being added separately, so
   * nothing here imports from that feature or registers the route.
   */
  protected readonly supportTicketsLink = ['/support-tickets'];

  private rawCounter(key: DashboardWidgetKey, metric: DashboardWidgetCounter): number | null {
    const value = this.state(key).widget?.data[metric];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  private loadAll(options: { background?: boolean } = {}): void {
    // Four independent subscriptions, fired in the same tick. Deliberately not
    // forkJoin/combineLatest: a combinator couples four unrelated tiles to the
    // slowest — and to the first failure.
    DASHBOARD_WIDGET_KEYS.forEach((key) => this.load(key, options));
  }

  private load(key: DashboardWidgetKey, options: { background?: boolean } = {}): void {
    this.patch(key, { status: 'loading', widget: null, errorMessage: 'errors.generic' });

    this.api
      .widget(key, this.period(), options)
      .pipe(
        tap((widget) => {
          this.patch(key, {
            status: widget?.available === true ? 'ready' : 'unavailable',
            widget: widget ?? null,
            errorMessage: 'errors.generic',
          });
        }),
        catchError((error: ApiError) => {
          // 404 = the key is gone from `DashboardService::KEYS`. Hide the tile;
          // never sign the operator out (hard rule 3). 403 is toasted centrally
          // and is a permission error, not a session error (hard rule 4) — it
          // lands in the generic inline error below.
          this.patch(key, {
            status: error?.statusCode === 404 ? 'hidden' : 'error',
            widget: null,
            errorMessage: error?.message || 'errors.generic',
          });
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(key: DashboardWidgetKey, state: DashboardWidgetState): void {
    this.states.update((current) => ({ ...current, [key]: state }));
  }

  private canSee(link: FlatNavLink): boolean {
    return this.permissions.hasAny(this.session.admin()?.role ?? null, link.permission);
  }
}

function initialStates(): Record<DashboardWidgetKey, DashboardWidgetState> {
  return DASHBOARD_WIDGET_KEYS.reduce(
    (accumulator, key) => {
      accumulator[key] = INITIAL_STATE;
      return accumulator;
    },
    {} as Record<DashboardWidgetKey, DashboardWidgetState>,
  );
}
