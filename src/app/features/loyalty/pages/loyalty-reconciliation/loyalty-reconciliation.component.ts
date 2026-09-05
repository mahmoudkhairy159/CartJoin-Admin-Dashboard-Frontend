import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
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
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import {
  LoyaltyPlatformReconciliation,
  LoyaltyReconciliationResult,
} from '@domain/models/loyalty.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { formatPoints } from '../../loyalty-display.util';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { LoyaltyApiService } from '../../services/loyalty-api.service';

/** Lifecycle of the run. `idle` is the landing state and must stay that way. */
export type ReconciliationRunStatus = 'idle' | 'running' | 'done' | 'error';

/**
 * `GET /loyalty/reconciliation` — **the single highest-risk screen in this
 * feature.** The verb is GET; the behaviour is a heavy write.
 *
 * `LoyaltyReconciliationService::reconcileTenant()` chunks every loyalty
 * account of every matched tenant in batches of
 * `loyalty.reconciliation_batch_size` (default 500), runs two aggregate
 * queries plus a reservation sum **per account**, and then either
 * creates/updates a `loyalty_risk_alerts` row or flips existing
 * OPEN/INVESTIGATING alerts to **RESOLVED** with a `resolved_at` stamp. With no
 * `tenant_id` that repeats for every tenant that owns a loyalty program.
 *
 * Everything about this component follows from that (Constraint 4):
 *
 * - **The landing state is `idle`.** The request is never issued on route
 *   activation. There is no `startWith`, no resolver, no prefetch, no polling
 *   and no interval anywhere in this file.
 * - **The only trigger is {@link run}**, which always goes through a
 *   `ConfirmDialog` first. There is no "refresh" button that silently re-runs,
 *   and the error state offers an explicit *re-run* that re-opens the dialog —
 *   never an automatic retry, because a retry would re-execute the whole job.
 * - **An all-tenants run needs a second, explicit acknowledgement** before the
 *   button enables, and the dialog copy names the blast radius.
 * - **Long-running treatment:** an indeterminate progress bar, a disabled
 *   trigger, and no client-side timeout at all — the call is fully synchronous
 *   with no job/polling variant, so any timeout shorter than the server's would
 *   abandon a run that is still mutating rows.
 * - **Navigating away mid-run is warned about**, in-app via
 *   {@link hasUnsavedChanges} (wired to `loyaltyReconciliationLeaveGuard`) and
 *   at the browser level via `beforeunload`.
 * - It is **idempotent in outcome but not in effect**: a re-run rewrites
 *   `evidence` on open alerts and can resolve an alert a human was
 *   mid-investigation on.
 *
 * The payload is only `{tenants_checked, mismatches, results[]}` — no
 * per-account detail, no account ids, no drift amounts, and no reference to the
 * alerts the run just created. So the result panel's most important control is
 * the link to `/loyalty/risk-alerts`; that is the only usable workflow the API
 * supports.
 */
@Component({
  selector: 'app-loyalty-reconciliation',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    HasPermissionDirective,
    EntityCardComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    StatCardComponent,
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

  readonly runStatus = signal<ReconciliationRunStatus>('idle');
  readonly errorMessage = signal('errors.generic');
  readonly result = signal<LoyaltyPlatformReconciliation | null>(null);
  /** The scope the completed result actually describes, not the current picker. */
  readonly ranForTenantId = signal<number | null>(null);

  /** Narrowing control; `null` means "every tenant with a loyalty program". */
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

  readonly tenantSource: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);

  constructor() {
    // The chosen scope lives in the URL so a narrowed run is shareable and
    // survives reload. It does **not** trigger anything: restoring `?tenantId=`
    // only pre-fills the picker. A URL that auto-fired this endpoint would let
    // a bookmark, a browser prefetch or a back-button restore mutate the
    // database (Constraint 4).
    const initial = positiveIntegerQueryValue(this.route.snapshot.queryParamMap.get('tenantId'));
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
          this.runStatus.set('running');
          this.result.set(null);
          this.ranForTenantId.set(tenantId);
          // No timeout operator, no retry operator, no shareReplay: each is a
          // way to re-issue or abandon a synchronous job that is mutating rows.
          return this.api.reconciliation(tenantId ?? undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (reconciliation) => {
          this.result.set(reconciliation ?? emptyReconciliation());
          this.runStatus.set('done');
        },
        error: (error: ApiError) => {
          // A 5xx here usually means the run exhausted time or memory on a
          // large tenant set — and it may still have written alerts before
          // failing, which is exactly why the recovery is a deliberate re-run
          // through the dialog rather than an automatic retry.
          this.errorMessage.set(error.message || 'errors.generic');
          this.runStatus.set('error');
        },
      });
  }

  /**
   * Consumed by `loyaltyReconciliationLeaveGuard`. The run is synchronous and
   * server-side: leaving does not stop it, but the operator loses the only
   * report of what it found, so it is worth a prompt.
   */
  hasUnsavedChanges(): boolean {
    return this.running();
  }

  /** Browser-level counterpart of the route guard (reload, tab close, back). */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.running()) {
      event.preventDefault();
      // Browsers ignore custom text now, but assigning returnValue is still
      // what makes the native prompt appear.
      event.returnValue = '';
    }
  }

  tenantName(tenantId: number | null): string {
    if (tenantId === null) {
      return this.i18n.instant('loyalty.allTenants');
    }
    return this.tenantLookup.nameFor(tenantId) ?? `#${tenantId}`;
  }

  resultTenantName(row: LoyaltyReconciliationResult): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  count(value: number | null | undefined): string {
    return formatPoints(value, this.locale);
  }

  /** Deep-links the alerts queue to the same scope the run used. */
  alertsQueryParams(): Record<string, number> {
    const tenantId = this.ranForTenantId();
    return tenantId === null ? {} : { tenantId };
  }

  hasMismatches(): boolean {
    return (this.result()?.mismatches ?? 0) > 0;
  }
}

/** A 204-ish body is not an error; it is a run that checked nothing. */
function emptyReconciliation(): LoyaltyPlatformReconciliation {
  return { tenants_checked: 0, mismatches: 0, results: [] };
}
