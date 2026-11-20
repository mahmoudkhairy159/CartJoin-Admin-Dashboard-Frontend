import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { LoyaltyPlatformOverview, LoyaltyTenantLiability } from '@domain/models/loyalty.model';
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
  DataTablePageEvent,
} from '@shared/components/data-table/data-table.component';
import { translatedComputed } from '@core/i18n/translated-computed';

const FIRST_PAGE: DataTablePageEvent = { page: 1, per_page: 15 };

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

  private readonly loadRequest = new Subject<DataTablePageEvent>();
  private query = FIRST_PAGE;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly page = signal<Paginated<LoyaltyTenantLiability> | null>(null);
  readonly summary = signal<LoyaltyPlatformOverview['summary'] | null>(null);
  readonly rows = computed(() => this.page()?.items ?? []);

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

  readonly totals = computed(() => ({
    outstanding: this.summary()?.outstanding_points ?? 0,
    reserved: this.summary()?.reserved_points ?? 0,
    available: this.summary()?.available_points ?? 0,
    negative: this.summary()?.negative_points ?? 0,
  }));
  readonly negativeTenantCount = computed(() => this.summary()?.negative_tenants ?? 0);

  constructor() {
    toObservable(this.tenantScope.tenantId)
      .pipe(
        switchMap((tenantId) => {
          this.query = FIRST_PAGE;
          this.page.set(null);
          this.summary.set(null);
          return this.loadRequest.pipe(
            startWith(this.query),
            switchMap((query) => this.fetch(query, tenantId ?? undefined)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  applyPage(query: DataTablePageEvent): void {
    this.query = query;
    this.loadRequest.next(query);
  }

  retry(): void {
    this.loadRequest.next(this.query);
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

  private fetch({ page, per_page: perPage }: DataTablePageEvent, tenantId?: number) {
    this.status.set('loading');

    return this.api.overview(page, perPage, tenantId).pipe(
      tap((overview) => {
        this.page.set(
          overview ? { items: overview.tenants, pagination: overview.pagination } : null,
        );
        this.summary.set(overview?.summary ?? null);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.page.set(null);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
