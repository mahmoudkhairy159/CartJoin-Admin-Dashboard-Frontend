import { RouterLink } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, Subscription, catchError, of, startWith, switchMap, tap, merge } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { stringQueryValue } from '@shared/utils/list-query';
import { revenueSnapshot } from '../../revenue-snapshot';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import {
  DEFAULT_REPORT_PERIOD,
  REPORT_PERIODS,
  ReportBreakdown,
  ReportMetric,
  ReportPeriod,
  ReportSections,
  ReportType,
  TopProductRow,
  isReportPeriod,
  isReportType,
  isValidReportRange,
  toReportSections,
} from '../../reports.types';
import { ReportExportAdapter, ReportExportState } from '../../services/report-export.adapter';
import { ReportsApiService } from '../../services/reports-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/**
 * `unknownType` is not an error state: the route param failed the union check,
 * so nothing was ever requested. `unavailable` is the backend's in-band
 * `available:false` — an HTTP **200** meaning "the nightly job has not written
 * this snapshot yet", which must never render as a failure or a 404.
 */
type ViewStatus =
  'loading' | 'ready' | 'unavailable' | 'error' | 'unknownType' | 'notFound' | 'invalidRange';

/**
 * One report snapshot — `GET /reports/{type}`.
 *
 * Scalar metrics use shared stat cards. Revenue, product, campaign and profit
 * details use snapshot tables without pagination.
 *
 * Three contract facts shape the whole component:
 *
 * - **The query surface is three parameters.** `period` (`daily|weekly|monthly`
 *   — hence a three-value segmented control and nothing more), `from` and `to`.
 *   The tenant scope interceptor adds the platform-admin `?tenantId=` filter to
 *   snapshot reads and the export enqueue only; that filter is frozen into the
 *   job server-side, so any period/filter change here resets the export UI
 *   rather than presenting an artifact built from the previous filters.
 * - **Unknown type and ungenerated report are the same 200.** The union is
 *   checked before any request, so `/reports/nonsense` renders not-found while
 *   `/reports/profit` with no snapshot renders "not generated yet".
 * - **Money is a bcmath string.** Every value is printed verbatim; nothing on
 *   this screen ever reaches `parseFloat`.
 */
@Component({
  selector: 'app-report-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    TranslatePipe,
    ActionButtonComponent,
    DateFieldComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatCardComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './report-view.component.html',
  styleUrl: './report-view.component.scss',
})
export class ReportViewComponent {
  readonly signedRevenue = ['net_revenue', 'net_external'] as const;
  readonly revenueDetails = ['gross_by_provider', 'refunded_by_rail'] as const;

  private readonly api = inject(ReportsApiService);
  private readonly exports = inject(ReportExportAdapter);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  private readonly loadRequest = new Subject<void>();
  private exportSubscription: Subscription | undefined;
  private downloadSubscription: Subscription | undefined;

  readonly exportPermission = REPORT_PERMISSIONS.export;
  /** Exactly three, from the controller's `in_array` check. */
  readonly periods = REPORT_PERIODS;

  readonly reportType = signal<ReportType | null>(null);
  readonly period = signal<ReportPeriod>(DEFAULT_REPORT_PERIOD);
  readonly status = signal<ViewStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly unavailableReason = signal('not_yet_available');
  readonly sections = signal<ReportSections | null>(null);
  readonly periodStart = signal<string | null>(null);
  readonly periodEnd = signal<string | null>(null);
  readonly generatedAt = signal<string | null>(null);
  readonly exportState = signal<ReportExportState | null>(null);
  readonly downloading = signal(false);

  readonly fromControl = new FormControl<string | null>(null);
  readonly toControl = new FormControl<string | null>(null);

  readonly title = translatedComputed(() => {
    const type = this.reportType();
    return type
      ? this.i18n.instant(`reports.types.${type}.title`)
      : this.i18n.instant('reports.title');
  });

  readonly metrics = computed<readonly ReportMetric[]>(() => this.sections()?.metrics ?? []);
  readonly breakdowns = computed<readonly ReportBreakdown[]>(
    () => this.sections()?.breakdowns ?? [],
  );
  readonly topProducts = computed<readonly TopProductRow[]>(
    () => this.sections()?.topProducts ?? [],
  );
  readonly tables = translatedComputed(() =>
    (this.sections()?.tables ?? []).map(({ key, rows }) => ({
      key,
      rows,
      label: this.metricLabel(key),
      columns: Object.keys(rows[0] ?? {}).map(
        (column): DataTableColumn<Record<string, unknown>> => ({
          key: column,
          header: this.metricLabel(column),
        }),
      ),
    })),
  );

  readonly topProductColumns = translatedComputed<readonly DataTableColumn<TopProductRow>[]>(() => [
    {
      key: 'name',
      header: this.i18n.instant('reports.topProducts.columns.product'),
      reference: (row) => ({
        type: 'product' as const,
        id: row.product_id === null ? null : +row.product_id,
      }),
    },
    {
      key: 'quantity',
      header: this.i18n.instant('reports.topProducts.columns.quantity'),
      align: 'end',
    },
    {
      key: 'revenue',
      header: this.i18n.instant('reports.topProducts.columns.revenue'),
      align: 'end',
    },
    {
      key: 'refunded',
      header: this.i18n.instant('reports.topProducts.columns.refunded'),
      align: 'end',
    },
  ]);
  readonly isEmptyAggregate = computed(
    () =>
      this.metrics().length === 0 &&
      this.breakdowns().length === 0 &&
      this.topProducts().length === 0 &&
      this.tables().length === 0,
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const type = params.get('type');
      this.reportType.set(isReportType(type) ? type : null);
      // A new report means the previous export job is irrelevant; leaving it on
      // screen would offer a download of a different report's data.
      this.resetExport();
      this.applyQueryParams(this.route.snapshot.queryParamMap);
      this.request();
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      // The URL also changes when navigating back or forward. The controls
      // already match when the change came from syncUrl().
      if (this.applyQueryParams(params)) {
        this.resetExport();
        this.request();
      }
    });

    this.fromControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onRangeChange());
    this.toControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onRangeChange());

    merge(this.loadRequest, dashboardLanguageChanges)
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetch()),
        takeUntilDestroyed(),
      )
      .subscribe();

    this.destroyRef.onDestroy(() => this.exportSubscription?.unsubscribe());
  }

  /**
   * The segmented control. Constrained to the three values the controller
   * accepts — anything else is a 422 raised by `abort_unless`, so there is no
   * free-text period and no "custom" option.
   */
  selectPeriod(period: ReportPeriod): void {
    if (!isReportPeriod(period) || this.period() === period) {
      return;
    }
    this.period.set(period);
    // The queued export froze the previous period at enqueue; keeping its
    // ready state on screen would offer one period's file under another's
    // controls. Reset instead of presenting a stale artifact.
    this.resetExport();
    this.syncUrl();
    this.request();
  }

  retry(): void {
    this.request();
  }

  clearRange(): void {
    this.fromControl.setValue(null, { emitEvent: false });
    this.toControl.setValue(null, { emitEvent: false });
    this.onRangeChange();
  } /** Human label for a metric key, falling back to a humanized key. */
  metricLabel(key: string): string {
    return this.translateOr(`reports.fields.${key}`, humanize(key));
  }

  breakdownLabel(key: string): string {
    return this.translateOr(`reports.fields.${key}`, humanize(key));
  }

  /**
   * Breakdown buckets are lowercased enum **names** the backend produced at
   * query time, plus a bare integer when an enum has lost a case. Neither is an
   * enum value we can look up in a generated label map, and an unknown bucket
   * must be shown, not dropped — so an unmapped key is humanized rather than
   * discarded.
   */
  bucketLabel(key: string): string {
    return this.translateOr(`reports.buckets.${key}`, humanize(key));
  }

  startExport(): void {
    const type = this.reportType();
    if (!type || this.status() === 'invalidRange') {
      return;
    }

    this.resetExport();
    this.exportSubscription = this.exports
      .startAndPoll(type, this.query(), { destroyRef: this.destroyRef })
      .subscribe((state) => this.handleExportState(state, type));
  }

  recheckExport(): void {
    const type = this.reportType();
    const jobId = this.exportState()?.jobId;
    if (!type || !jobId) {
      this.startExport();
      return;
    }

    this.exportSubscription?.unsubscribe();
    this.exportSubscription = this.exports
      .pollStatus(jobId, type, { destroyRef: this.destroyRef })
      .subscribe((state) => this.handleExportState(state, type));
  }

  private handleExportState(state: ReportExportState, type: ReportType): void {
    this.exportState.set(state);
    if (state.phase === 'ready' && (type === 'coupons' || type === 'profit')) {
      this.request();
    }
  }

  /**
   * The finished export is a private JSON file behind an authenticated fetch,
   * not a link: `GET /reports/exports/{jobId}/download` is served by the same
   * guard/permission pair as the rest of the API, and the status payload never
   * names a URL to follow. The path is composed here from the job id.
   */
  downloadExport(): void {
    const state = this.exportState();
    const jobId = state?.jobId;
    if (!jobId || this.downloading()) {
      return;
    }

    this.downloading.set(true);
    this.downloadSubscription = this.api
      .download(jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloading.set(false);
          this.saveBlob(blob, `${this.reportType() ?? 'report'}_${jobId}.json`);
        },
        error: (error: ApiError) => {
          this.downloading.set(false);
          // A dead file is the same story as a dead job row: re-run, never
          // retry the link.
          this.exportState.set({
            ...(state ?? {}),
            phase: 'expired',
            message: error.message || 'reports.export.gone',
          });
        },
      });
  }

  private applyQueryParams(params: ParamMap): boolean {
    const requestedPeriod = params.get('period');
    const period = isReportPeriod(requestedPeriod) ? requestedPeriod : DEFAULT_REPORT_PERIOD;
    const from = stringQueryValue(params.get('from')) ?? null;
    const to = stringQueryValue(params.get('to')) ?? null;
    if (
      this.period() === period &&
      this.fromControl.value === from &&
      this.toControl.value === to
    ) {
      return false;
    }

    this.period.set(period);
    this.fromControl.setValue(from, { emitEvent: false });
    this.toControl.setValue(to, { emitEvent: false });
    return true;
  }

  private onRangeChange(): void {
    // Same frozen-filter reasoning as the period switch: the in-flight or
    // ready export was built from the previous from/to window.
    this.resetExport();
    this.syncUrl();
    this.request();
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        period: this.period() === DEFAULT_REPORT_PERIOD ? null : this.period(),
        from: this.fromControl.value?.trim() || null,
        to: this.toControl.value?.trim() || null,
      },
      queryParamsHandling: 'merge',
    });
  }

  private query() {
    return {
      period: this.period(),
      from: this.fromControl.value?.trim() || undefined,
      to: this.toControl.value?.trim() || undefined,
    };
  }

  private request(): void {
    this.loadRequest.next();
  }

  /** Cancels an in-flight export poll and drops any artifact from the screen. */
  private resetExport(): void {
    this.exportSubscription?.unsubscribe();
    this.exportSubscription = undefined;
    this.downloadSubscription?.unsubscribe();
    this.downloadSubscription = undefined;
    this.downloading.set(false);
    this.exportState.set(null);
  }

  private fetch() {
    const type = this.reportType();

    if (!type) {
      // Never requested: an unknown type would answer 200 `available:false`,
      // which would read as "not generated yet" for a URL that can never work.
      this.sections.set(null);
      this.status.set('unknownType');
      return of(undefined);
    }

    const query = this.query();
    if (!isValidReportRange(query.from, query.to)) {
      this.sections.set(null);
      this.status.set('invalidRange');
      return of(undefined);
    }

    this.status.set('loading');

    return this.api.read(type, query).pipe(
      tap((response) => {
        if (!response.available) {
          this.sections.set(null);
          this.unavailableReason.set(response.reason);
          this.status.set('unavailable');
          return;
        }

        this.periodStart.set(response.period_start ?? null);
        this.periodEnd.set(response.period_end ?? null);
        this.generatedAt.set(response.generated_at ?? null);
        const aggregate = type === 'revenue' ? revenueSnapshot(response.data) : response.data;
        this.sections.set(toReportSections(aggregate));
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.sections.set(null);
        this.status.set(error.statusCode === 404 ? 'notFound' : 'error');
        return of(undefined);
      }),
    );
  }

  private translateOr(key: string, fallback: string): string {
    const translated = this.i18n.instant(key);
    // ngx-translate echoes the key back when it is missing; that is the signal
    // that the backend grew a column this build does not have copy for.
    return translated === key ? fallback : translated;
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}

/** `net_revenue` → `Net revenue`. Only ever a fallback for missing copy. */
function humanize(key: string): string {
  const spaced = key.replace(/[_-]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
