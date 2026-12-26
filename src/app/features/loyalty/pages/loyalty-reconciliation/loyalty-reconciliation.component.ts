import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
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
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, filter, switchMap, takeUntil } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import {
  LoyaltyReconciliationJob,
  LoyaltyReconciliationQueued,
} from '@domain/models/loyalty.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { formatPoints } from '../../loyalty-display.util';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { LoyaltyApiService } from '../../services/loyalty-api.service';

/** Lifecycle of the queue request. `idle` is the landing state and must stay that way. */
export type ReconciliationRunStatus = 'idle' | 'running' | 'done' | 'error';

/**
 * `POST /loyalty/reconciliation` → `202` (LOYALTY-OPEN-1 closed 2026-09-10).
 * The screen queues one `ReconcileLoyaltyBalancesJob` per tenant in scope;
 * the sweep runs on the maintenance queue and writes its findings to
 * `loyalty_risk_alerts`, so the follow-up is always the risk-alert queue.
 *
 * It is still a bulk operation over real tenants, so the guard rails stay:
 * the landing state is `idle` (nothing fires on activation), the only trigger
 * is {@link run} behind a `ConfirmDialog`, and a platform-wide run needs an
 * explicit acknowledgement. What went away with the synchronous GET: the
 * leave guard, the browser `beforeunload` prompt and the "do not navigate
 * away" copy — a queued job is not lost when the page is left.
 */
@Component({
  selector: 'app-loyalty-reconciliation',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    HasPermissionDirective,

    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    RelativeDateComponent,
  ],
  templateUrl: './loyalty-reconciliation.component.html',
  styleUrl: './loyalty-reconciliation.component.scss',
})
export class LoyaltyReconciliationComponent {
  private readonly api = inject(LoyaltyApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissions = LOYALTY_PERMISSIONS;

  readonly scopeMode = signal<'tenant' | 'all'>('tenant');
  readonly queuedAt = signal<string | null>(null);
  readonly runStatus = signal<ReconciliationRunStatus>('idle');
  readonly errorMessage = signal('errors.generic');
  readonly result = signal<LoyaltyReconciliationQueued | null>(null);
  readonly refreshErrors = signal<ReadonlyMap<string, string>>(new Map());
  /** A job ID supersedes that row's status lookup. A new queue submission cancels all lookups. */
  private readonly cancelRefresh = new Subject<string | null>();
  /** The scope the completed result actually describes, not the current picker. */
  readonly ranForTenantId = signal<number | null>(null);

  /** Narrowing control; `null` means "every tenant with a loyalty program". */
  private readonly tenantScope = inject(TenantScopeService);
  readonly tenantScopeLocked = this.tenantScope.isScoped;
  readonly tenantControl = new FormControl<number | null>(null);
  readonly tenantId = signal<number | null>(null);

  /**
   * The extra gate in front of an all-tenants run. An operator must choose a
   * tenant **or** deliberately opt into the platform-wide run; the trigger
   * stays disabled until one of those is true, so the expensive default is
   * never one stray click away.
   */
  readonly allTenantsAcknowledged = signal(false);

  readonly running = computed(() => this.runStatus() === 'running');
  readonly canRun = computed(
    () => !this.running() && (this.tenantId() !== null || this.allTenantsAcknowledged()),
  );
  readonly isAllTenantsRun = computed(() => this.tenantId() === null);

  readonly tenantSource: EntitySelectSource = tenantPicker(this.tenantsApi);

  readonly jobColumns = translatedComputed<readonly DataTableColumn<LoyaltyReconciliationJob>[]>(
    () => [
      {
        key: 'tenant_id',
        header: this.i18n.instant('loyalty.reconciliation.columns.tenant'),
        reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
        // The queue endpoint resolves `tenant_name` per row; the cached
        // session-wide lookup covers responses from before the enrichment,
        // and the muted `#id` is the last fallback.
        referenceName: (row) => row.tenant_name ?? this.tenantLookup.nameFor(row.tenant_id) ?? null,
      },
      { key: 'job_id', header: this.i18n.instant('loyalty.reconciliation.columns.job') },
    ],
  );

  constructor() {
    // The chosen scope lives in the URL so a narrowed run is shareable and
    // survives reload. It does **not** trigger anything: restoring `?tenantId=`
    // only pre-fills the picker. A URL that auto-fired this endpoint would let
    // a bookmark, a browser prefetch or a back-button restore mutate the
    // database (Constraint 4).
    const initial =
      this.tenantScope.tenantId() ??
      positiveIntegerQueryValue(this.route.snapshot.queryParamMap.get('tenantId'));
    if (this.tenantScopeLocked()) {
      this.tenantControl.disable({ emitEvent: false });
    }
    if (initial !== undefined) {
      this.tenantId.set(initial);
      this.tenantControl.setValue(initial, { emitEvent: false });
    }

    this.tenantControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      const next = value ?? null;
      this.tenantId.set(next);
      if (next !== null) {
        // Picking a tenant retires the platform-wide acknowledgement; clearing
        // the picker later must ask for it again.
        this.allTenantsAcknowledged.set(false);
      }
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tenantId: next },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  chooseScope(mode: 'tenant' | 'all'): void {
    if (this.running() || this.tenantScopeLocked()) return;
    this.scopeMode.set(mode);
    this.allTenantsAcknowledged.set(false);
    if (mode === 'all') this.tenantControl.setValue(null);
  }

  toggleAllTenants(checked: boolean): void {
    this.allTenantsAcknowledged.set(checked);
  }

  /**
   * The **only** path to the endpoint. Always confirms first; the dialog copy
   * differs by blast radius, and the all-tenants variant is marked destructive
   * because it rewrites alert state across every tenant.
   */
  run(): void {
    if (!this.canRun()) {
      return;
    }

    const tenantId = this.tenantId();
    const allTenants = tenantId === null;
    const data: ConfirmDialogData = allTenants
      ? {
          title: 'loyalty.reconciliation.confirm.allTitle',
          body: 'loyalty.reconciliation.confirm.allBody',
          confirmLabel: 'loyalty.reconciliation.confirm.action',
          destructive: true,
        }
      : {
          title: 'loyalty.reconciliation.confirm.tenantTitle',
          body: 'loyalty.reconciliation.confirm.tenantBody',
          bodyParams: { tenant: this.tenantName(tenantId) },
          confirmLabel: 'loyalty.reconciliation.confirm.action',
        };

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.cancelRefresh.next(null);
          this.refreshErrors.set(new Map());
          this.runStatus.set('running');
          this.result.set(null);
          this.ranForTenantId.set(tenantId);
          return this.api.queueReconciliation(tenantId ?? undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (queued) => {
          this.result.set(queued ?? emptyQueued());
          this.queuedAt.set(new Date().toISOString());
          this.runStatus.set('done');
        },
        error: (error: ApiError) => {
          // Queueing failed before any job was dispatched (validation, 5xx).
          // Recovery stays behind the dialog: it is still a bulk operation.
          this.errorMessage.set(error.message || 'errors.generic');
          this.runStatus.set('error');
        },
      });
  }

  tenantName(tenantId: number | null): string {
    if (tenantId === null) {
      return this.i18n.instant('loyalty.allTenants');
    }
    return this.tenantLookup.nameFor(tenantId) ?? `#${tenantId}`;
  }

  count(value: number | null | undefined): string {
    return formatPoints(value, this.locale);
  }

  /** Deep-links the alerts queue to the same scope the run used. */
  alertsQueryParams(): Record<string, number> {
    const tenantId = this.ranForTenantId();
    return tenantId === null ? {} : { tenantId };
  }

  refreshRun(job: LoyaltyReconciliationJob): void {
    const { job_id: jobId, tenant_id: tenantId } = job;
    const matches = (entry: LoyaltyReconciliationJob) =>
      entry.job_id === jobId && entry.tenant_id === tenantId;
    if (!this.result()?.jobs.some(matches)) return;

    this.cancelRefresh.next(jobId);
    if (this.refreshErrors().has(jobId)) {
      const errors = new Map(this.refreshErrors());
      errors.delete(jobId);
      this.refreshErrors.set(errors);
    }
    this.api
      .reconciliationRun(jobId)
      .pipe(
        takeUntil(this.cancelRefresh.pipe(filter((id) => id === null || id === jobId))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (run) => {
          if (!run || !matches(run)) return;
          const { status, mismatches, completed_at } = run;
          this.result.update(
            (result) =>
              result && {
                ...result,
                jobs: result.jobs.map((entry) =>
                  matches(entry) ? { ...entry, status, mismatches, completed_at } : entry,
                ),
              },
          );
        },
        error: (error: ApiError) => {
          this.refreshErrors.update((errors) =>
            new Map(errors).set(jobId, error?.message || 'errors.generic'),
          );
        },
      });
  }

  hasQueued(): boolean {
    return (this.result()?.tenants_queued ?? 0) > 0;
  }
}

/** A missing body is not an error; it is a run that queued nothing. */
function emptyQueued(): LoyaltyReconciliationQueued {
  return { tenants_queued: 0, jobs: [] };
}
