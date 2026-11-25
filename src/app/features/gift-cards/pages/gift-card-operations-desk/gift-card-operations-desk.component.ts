import { formatMoney } from '@shared/utils/money-format';
import { DatePipe, KeyValuePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  OnInit,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, map, of, startWith, switchMap } from 'rxjs';

import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  GiftCardDeskCommand,
  GiftCardDeskKind,
  GiftCardMigrationStatus,
  GiftCardOperationCase,
  GiftCardReconciliationRun,
} from '../../models/gift-card-operations.model';
import { GiftCardOperationsApiService } from '../../services/gift-card-operations-api.service';

@Component({
  selector: 'app-gift-card-operations-desk',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    DatePipe,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    KeyValuePipe,
    LoadingBlockComponent,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './gift-card-operations-desk.component.html',
  styleUrl: './gift-card-operations-desk.component.scss',
})
export class GiftCardOperationsDeskComponent implements OnInit {
  readonly formatMoney = formatMoney;
  readonly kind = input.required<GiftCardDeskKind>();
  private readonly api = inject(GiftCardOperationsApiService);
  private readonly tenantApi = inject(TenantsApiService);
  private readonly tenantScope = inject(TenantScopeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  private readonly loadCase = new Subject<string | null>();
  private readonly loadRun = new Subject<{ id: string; page: number } | null>();

  readonly tenantControl = new FormControl<number | null>({
    value: this.tenantScope.tenantId(),
    disabled: this.tenantScope.isScoped(),
  });
  readonly tenantSource: EntitySelectSource = tenantPicker(this.tenantApi);
  readonly view = signal<'cases' | 'runs'>('cases');
  readonly statusFilter = new FormControl('', { nonNullable: true });
  readonly severityFilter = new FormControl('', { nonNullable: true });
  readonly statuses = ['open', 'acknowledged', 'investigating', 'resolved', 'dismissed'];
  readonly severities = ['high', 'medium', 'low'];
  readonly reason = new FormControl('', { nonNullable: true });
  readonly assignee = new FormControl<number | null>(null);
  readonly page = signal(1);
  readonly pageSize = signal(25);
  readonly total = signal(0);
  readonly cases = signal<GiftCardOperationCase[]>([]);
  readonly runs = signal<GiftCardReconciliationRun[]>([]);
  readonly selectedCase = signal<GiftCardOperationCase | null>(null);
  readonly selectedRun = signal<GiftCardReconciliationRun | null>(null);
  readonly detailBusy = signal(false);
  readonly detailError = signal(false);
  readonly listState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly writing = signal(false);
  readonly mutationError = signal(false);
  readonly migration = signal<GiftCardMigrationStatus | null>(null);
  readonly migrationUnavailable = signal(false);
  readonly lastSuccess = signal<string | null>(null);
  readonly canStartRun = signal(false);

  readonly possibleActions = computed<GiftCardDeskCommand[]>(() => {
    const item = this.selectedCase();
    if (!item?.can_manage) return [];

    if (this.kind() === 'reconciliation') {
      return ['assign', 'recheck', 'verify', 'resolve', 'dismiss'];
    }

    const actions: GiftCardDeskCommand[] = ['assign'];
    if (item.status === 'open') actions.push('acknowledge');
    if (item.status === 'open' || item.status === 'acknowledged') actions.push('investigate');
    if (item.status === 'investigating') actions.push('resolve');
    return [...actions, 'dismiss'];
  });

  readonly caseEvidence = computed(() =>
    Object.entries(this.selectedCase()?.evidence ?? {})
      .filter(
        ([key, value]) =>
          !['card_public_id', 'currency_id', 'order_id', 'refund_id'].includes(key) &&
          (typeof value === 'string' || typeof value === 'number'),
      )
      .map(([key, value]) => ({ key, value })),
  );

  private pendingRunRequest: { tenantId: number; key: string } | null = null;

  ngOnInit(): void {
    this.reload
      .pipe(
        startWith(undefined),
        switchMap(() => {
          this.listState.set('loading');
          const tenantId = this.tenantControl.value ?? undefined;
          const page = this.page();
          const perPage = this.pageSize();
          if (this.view() === 'runs') {
            return this.api.runs(page, perPage, tenantId).pipe(
              map((data) => ({ kind: 'runs' as const, data })),
              catchError(() => of(null)),
            );
          }

          return this.api
            .cases(this.kind(), {
              tenantId,
              page,
              per_page: perPage,
              status: this.statusFilter.value || undefined,
              severity: this.severityFilter.value || undefined,
            })
            .pipe(
              map((data) => ({ kind: 'cases' as const, data })),
              catchError(() => of(null)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result?.data) {
          this.listState.set('error');
          return;
        }
        this.listState.set('ready');
        if (result.kind === 'runs') {
          this.runs.set(result.data.runs.items);
          this.total.set(result.data.runs.pagination.total);
          this.lastSuccess.set(result.data.last_successful_run_at);
          this.canStartRun.set(result.data.can_manage);
          return;
        }
        this.cases.set(result.data.items);
        this.total.set(result.data.pagination.total);
      });

    this.loadCase
      .pipe(
        switchMap((id) =>
          id === null
            ? of(undefined)
            : this.api
                .case(this.kind(), id, this.tenantControl.value ?? undefined)
                .pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => {
        this.detailBusy.set(false);
        this.detailError.set(data === null);
        this.selectedCase.set(data ?? null);
      });
    this.loadRun
      .pipe(
        switchMap((request) =>
          request === null
            ? of(undefined)
            : this.api
                .run(request.id, request.page, this.tenantControl.value ?? undefined)
                .pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => {
        this.detailBusy.set(false);
        this.detailError.set(data === null);
        this.selectedRun.set(data ?? null);
      });
    this.tenantControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.resetPage();
      this.refreshMigration();
    });
    this.statusFilter.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.resetPage());
    this.severityFilter.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.resetPage());
    this.refreshMigration();
  }

  setView(view: 'cases' | 'runs'): void {
    if (this.view() !== view) {
      this.view.set(view);
      this.resetPage();
    }
  }

  refresh(): void {
    this.reload.next();
    this.refreshMigration();
  }

  switchPage(event: PageEvent): void {
    this.closeDetail();
    this.page.set(event.pageIndex + 1);
    this.pageSize.set(event.pageSize);
    this.reload.next();
  }

  selectCase(id: string): void {
    this.closeDetail();
    this.reason.reset();
    this.assignee.reset();
    this.detailBusy.set(true);
    this.loadCase.next(id);
  }

  selectRun(id: string, page = 1): void {
    this.closeDetail();
    this.detailBusy.set(true);
    this.loadRun.next({ id, page });
  }

  openFinding(id: string): void {
    this.setView('cases');
    this.selectCase(id);
  }

  closeDetail(): void {
    this.loadCase.next(null);
    this.loadRun.next(null);
    this.mutationError.set(false);
  }

  needsReason(action: GiftCardDeskCommand): boolean {
    return action === 'resolve' || action === 'dismiss';
  }

  runCommand(action: GiftCardDeskCommand): void {
    const item = this.selectedCase();
    const reason = this.reason.value.trim();
    if (!item?.can_manage || this.writing() || (this.needsReason(action) && !reason)) return;
    this.writing.set(true);
    this.mutationError.set(false);
    this.api
      .command(
        this.kind(),
        item.public_id,
        action,
        item.version,
        reason,
        action === 'assign' ? (this.assignee.value ?? undefined) : undefined,
      )
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.writing.set(false);
        if (!result) {
          this.mutationError.set(true);
          return;
        }
        this.reload.next();
        this.selectCase(item.public_id);
      });
  }

  startRun(): void {
    const tenantId = this.tenantControl.value;
    if (tenantId === null || !this.canStartRun() || this.writing()) return;
    if (this.pendingRunRequest?.tenantId !== tenantId) {
      this.pendingRunRequest = { tenantId, key: crypto.randomUUID() };
    }
    this.writing.set(true);
    this.mutationError.set(false);
    this.api
      .startRun(tenantId, this.pendingRunRequest.key)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.writing.set(false);
        if (!result) {
          this.mutationError.set(true);
          return;
        }
        this.pendingRunRequest = null;
        this.reload.next();
        this.selectRun(result.public_id);
      });
  }

  label(value: string): string {
    return value.replaceAll('_', ' ');
  }

  private resetPage(): void {
    this.page.set(1);
    this.closeDetail();
    this.reload.next();
  }

  private refreshMigration(): void {
    if (this.kind() !== 'security') return;
    const tenantId = this.tenantControl.value ?? undefined;
    this.migration.set(null);
    this.migrationUnavailable.set(false);
    this.api
      .migrationStatus(tenantId)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if ((this.tenantControl.value ?? undefined) !== tenantId) return;
        const valid =
          !!result?.checked_at &&
          Number.isFinite(result.raw_code_rows_pending_cleanup) &&
          Number.isFinite(result.quarantined_cards);
        this.migration.set(valid ? result : null);
        this.migrationUnavailable.set(!valid);
      });
  }
}
