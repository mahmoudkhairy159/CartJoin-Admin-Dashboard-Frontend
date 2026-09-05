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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { WalletPlatformOverview } from '@domain/models/wallet.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatCardComponent, StatCardTone } from '@shared/components/stat-card/stat-card.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import { WalletApiService } from '../../services/wallet-api.service';

/**
 * `GET /wallet/overview` — the platform liability aggregate.
 *
 * Structural consequences of the contract (`wallet.md`, verified against
 * `WalletReportingService::platformOverview()`):
 *
 * - The response `data` is **one flat object**: no `data[]`, no `items[]`, no
 *   `pagination`. So there is no `ListPageController`, no `app-data-table`, no
 *   pager and no page-size selector — the whole aggregate arrives at once and
 *   is rendered as KPI tiles.
 * - The only two narrowing params are **`tenant_id` and `currency_id`, in
 *   snake_case**, read straight off the request rather than through an
 *   `EloquentFilter`. The URL keeps the dashboard-wide camelCase
 *   `tenantId`/`currencyId`; `WalletApiService.overview()` translates at the
 *   wire edge. That is the `invoice-sequence-integrity` treatment, and it is
 *   why the snake_case spelling never leaks into a shareable link.
 * - `total_posted_liability`, `total_held` and `total_available` are **bcmath
 *   money strings** (CLAUDE.md hard rule 6). They reach the DOM byte-for-byte;
 *   nothing here parses, rounds, sums or compares them numerically. The one
 *   inspection performed is a leading-`-` **string** test, purely to tint a
 *   negative available balance.
 * - The counters are plain integers, so they render through `String(...)` —
 *   never through a locale number formatter that would re-shape them.
 *
 * There is no export on this guard, so there is no export control.
 */
@Component({
  selector: 'app-wallet-overview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatCardComponent,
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

  private readonly loadRequest = new Subject<void>();

  readonly permissions = WALLET_PERMISSIONS;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly overview = signal<WalletPlatformOverview | null>(null);

  readonly tenantControl = new FormControl<number | null>(null);
  readonly currencyControl = new FormControl<number | null>(null);

  readonly tenantId = signal<number | null>(null);
  readonly currencyId = signal<number | null>(null);

  /** "All tenants" badge whenever the aggregate is unscoped (plan §5.2). */
  readonly isAllTenants = computed(() => this.tenantId() === null);
  readonly isScoped = computed(() => this.tenantId() !== null || this.currencyId() !== null);

  readonly tenantSource: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);
  readonly currencySource: EntitySelectSource = (query) =>
    this.currenciesApi.listDropdown(query.search);

  /**
   * `bcsub(posted, held, 2)` may legitimately be negative — an over-held
   * account set. Detected as a **string prefix**, never by parsing: the point
   * of hard rule 6 is that this value is never routed through a JS number.
   */
  readonly availableTone = computed<StatCardTone>(() =>
    this.money('total_available').trim().startsWith('-') ? 'danger' : 'neutral',
  );

  readonly frozenTone = computed<StatCardTone>(() =>
    this.rawCount('frozen_accounts') > 0 ? 'warning' : 'neutral',
  );

  readonly openCasesTone = computed<StatCardTone>(() =>
    this.rawCount('open_cases') > 0 ? 'danger' : 'neutral',
  );

  /** Whether the queue link is worth offering — it is gated on its own key too. */
  readonly hasOpenCases = computed(() => this.rawCount('open_cases') > 0);

  readonly asOf = computed(() => {
    const value = this.overview()?.as_of;
    return typeof value === 'string' && value
      ? formatBackendUtcDateTime(value, this.locale, 'medium', this.emptyValue())
      : this.emptyValue();
  });

  readonly casesLink = ['/wallet', 'reconciliation-cases'];

  constructor() {
    // The scope lives in the URL so a narrowed aggregate is shareable and
    // survives reload (CLAUDE.md, "State and data patterns"). Params are the
    // dashboard-wide camelCase spelling; the snake_case the endpoint wants is
    // applied by the service and never appears in a link.
    const params = this.route.snapshot.queryParamMap;
    const tenantId = positiveIntegerQueryValue(params.get('tenantId'));
    const currencyId = positiveIntegerQueryValue(params.get('currencyId'));

    if (tenantId !== undefined) {
      this.tenantId.set(tenantId);
      this.tenantControl.setValue(tenantId, { emitEvent: false });
    }
    if (currencyId !== undefined) {
      this.currencyId.set(currencyId);
      this.currencyControl.setValue(currencyId, { emitEvent: false });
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

    this.loadRequest
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetch()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  retry(): void {
    this.loadRequest.next();
  }

  clearScope(): void {
    this.tenantControl.setValue(null);
    this.currencyControl.setValue(null);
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

  /** An integer counter, rendered as its own digits. */
  count(key: 'total_accounts' | 'frozen_accounts' | 'closed_accounts' | 'open_cases'): string {
    const value = this.overview()?.[key];
    return typeof value === 'number' && Number.isFinite(value)
      ? String(value)
      : this.emptyValue();
  }

  emptyValue(): string {
    return this.i18n.instant('wallet.emptyValue');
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
      queryParams: { tenantId: this.tenantId(), currencyId: this.currencyId() },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private fetch() {
    this.status.set('loading');
    // `undefined`, not `null`: `toQueryParams` drops the key entirely, so the
    // unscoped aggregate is requested with no `tenant_id=` parameter at all.
    const query = {
      tenant_id: this.tenantId() ?? undefined,
      currency_id: this.currencyId() ?? undefined,
    };

    return this.api.overview(query).pipe(
      tap((overview) => {
        this.overview.set(overview ?? null);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        // 403 is toasted centrally and the route is already gated by
        // `permissionGuard`; either way a failed aggregate is never a session
        // error and never signs the operator out (hard rules 3 and 4). There is
        // no 404 and no 422 on this endpoint.
        this.errorMessage.set(error.message || 'errors.generic');
        this.overview.set(null);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
