import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { LoyaltyTenantLiability } from '@domain/models/loyalty.model';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { formatPoints, formatSignedPoints } from '../../loyalty-display.util';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { translatedComputed } from '@core/i18n/translated-computed';

/**
 * `GET /loyalty/overview` — the cross-tenant loyalty **points**-liability
 * aggregate. One row per tenant that owns at least one loyalty program.
 *
 * Three structural facts shape this screen, all verified against
 * `LoyaltyReportingService`:
 *
 * - **`data` is a flat `{tenants: […]}` object**, not a paginated list
 *   (Constraint 1). There is no `pagination`, no total and no `page` param, so
 *   there is no `ListPageController`, no `app-data-table` and **no pager**.
 * - **Every query parameter is ignored** (Constraint 7).
 *   `platformOverview(array $filters = [])` never reads its argument, so
 *   `?tenant_id=4` returns every tenant with a 200. Rendering a filter control
 *   here would be a dead input, so there is **no filter bar at all** — this is
 *   the one cross-tenant screen in the dashboard with none.
 * - **There is no money on this surface** (Constraint 5). `currency_id` is a
 *   hardcoded `null`, there is no points-to-currency rate anywhere on this
 *   API, and the figures are plain integers. No currency column, no currency
 *   lookup, and the copy never calls this a monetary liability.
 *
 * `tenant` is neither eager-loaded nor serialised (Constraint 9): rows carry a
 * bare `tenant_id`, so the owning-tenant name is resolved from the cached
 * session-wide `TenantLookup` rather than with a per-row request.
 */
@Component({
  selector: 'app-loyalty-overview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    TranslatePipe,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    StatCardComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './loyalty-overview.component.html',
  styleUrl: './loyalty-overview.component.scss',
})
export class LoyaltyOverviewComponent {
  readonly tenantScope = inject(TenantScopeService);
  private readonly api = inject(LoyaltyApiService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  readonly tenantLookup = inject(TenantLookup);

  private readonly loadRequest = new Subject<void>();

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly rows = signal<readonly LoyaltyTenantLiability[]>([]);

  readonly negativeRowClass = (row: LoyaltyTenantLiability): string | null =>
    row.negative_points < 0 ? 'loyalty-overview__row--negative' : null;

  readonly columns = translatedComputed<readonly DataTableColumn<LoyaltyTenantLiability>[]>(() => [
    {
      key: 'tenant_id',
      header: this.i18n.instant('loyalty.overview.columns.tenant'),
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
    },
    {
      key: 'outstanding_points',
      header: this.i18n.instant('loyalty.overview.columns.outstanding'),
      align: 'end',
    },
    {
      key: 'reserved_points',
      header: this.i18n.instant('loyalty.overview.columns.reserved'),
      align: 'end',
    },
    {
      key: 'available_points',
      header: this.i18n.instant('loyalty.overview.columns.available'),
      align: 'end',
    },
    {
      key: 'negative_points',
      header: this.i18n.instant('loyalty.overview.columns.negative'),
      align: 'end',
    },
  ]);

  /** Platform roll-up. Integer sums — safe, and never routed through money code. */
  readonly totals = computed(() => {
    const rows = this.rows();
    const sum = (pick: (row: LoyaltyTenantLiability) => number): number =>
      rows.reduce((total, row) => total + (Number.isFinite(pick(row)) ? pick(row) : 0), 0);

    return {
      outstanding: sum((row) => row.outstanding_points),
      reserved: sum((row) => row.reserved_points),
      available: sum((row) => row.available_points),
      negative: sum((row) => row.negative_points),
    };
  });

  /** A non-zero `negative_points` anywhere is itself a data-integrity signal. */
  readonly negativeTenantCount = computed(
    () => this.rows().filter((row) => row.negative_points < 0).length,
  );

  constructor() {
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

  tenantName(row: LoyaltyTenantLiability): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  points(value: number | null | undefined): string {
    return formatPoints(value, this.locale);
  }

  signedPoints(value: number | null | undefined): string {
    return formatSignedPoints(value, this.locale);
  }

  /**
   * `available_points` is `max(0, outstanding − reserved)` server-side, so a
   * tenant whose reservations exceed its live lots reads as a flat `0`. The raw
   * signed figure is recomputed here purely to warn about that clamp; it is
   * never sent anywhere and never replaces the server's value.
   */
  rawAvailable(row: LoyaltyTenantLiability): number {
    return row.outstanding_points - row.reserved_points;
  }

  isClamped(row: LoyaltyTenantLiability): boolean {
    return this.rawAvailable(row) < 0;
  }

  emptyValue(): string {
    return this.i18n.instant('loyalty.emptyValue');
  }

  private fetch() {
    this.status.set('loading');

    return this.api.overview().pipe(
      tap((overview) => {
        // A flat aggregate — never a `Paginated<T>`; nothing here is paged.
        this.rows.set(overview?.tenants ?? []);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.rows.set([]);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
