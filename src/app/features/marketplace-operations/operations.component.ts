import { formatMoney } from '@shared/utils/money-format';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import {
  DataTableComponent,
  DataTableColumn,
} from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { CodExceptionsComponent } from './cod-exceptions.component';
import { OperationsApiService } from './operations-api.service';
import { OperationsCaseListComponent } from './operations-case-list.component';
import { OPERATIONS_QUEUE_KEYS, OperationsSummary, QueueItem, QueueKey } from './operations.models';
import { OPERATIONS_PERMISSIONS, RECONCILIATION_READ_PERMISSIONS } from './operations.permissions';
import { ReconciliationDetailComponent } from './reconciliation-detail.component';
import { ReconciliationSelection, isReconciliationQueue } from './reconciliation.models';
import { productReviewActionLabel } from '@features/products/models/product-review.model';
import { tenantVendorStatusLabels } from '@features/tenant-vendors/pages/tenant-vendor-list/tenant-vendor-list-view';

type OperationsSection = 'cases' | 'queues' | 'cod-statements';

@Component({
  selector: 'app-marketplace-operations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    TranslatePipe,
    DataTableComponent,
    DataTableCellDirective,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    StatCardComponent,
    LocalDateTimePipe,
    OperationsCaseListComponent,
    ReconciliationDetailComponent,
    CodExceptionsComponent,
  ],
  templateUrl: './operations.component.html',
  styleUrl: './operations.component.scss',
})
export class OperationsComponent {
  readonly formatMoney = formatMoney;
  readonly publicationLabel = productReviewActionLabel;
  private readonly api = inject(OperationsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  readonly scope = inject(TenantScopeService);
  readonly i18n = inject(I18nService);
  readonly linkStatusLabels = translatedComputed<Readonly<Record<number, string>>>(
    () => tenantVendorStatusLabels(this.i18n),
  );
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  readonly canReadCodStatements = computed(() =>
    this.permissions.has(this.session.admin()?.role, OPERATIONS_PERMISSIONS.showCodStatements),
  );
  readonly section = computed<OperationsSection>(() => {
    const section = this.params().get('section');
    if (section === 'cod-statements' && this.canReadCodStatements()) return section;
    return section === 'queues' ? section : 'cases';
  });
  readonly tenantId = computed(
    () => this.scope.tenantId() ?? positiveIntegerQueryValue(this.params().get('tenantId')) ?? null,
  );
  readonly queueKey = computed<QueueKey>(() => {
    const key = this.params().get('queue');
    return this.queueKeys().find((value) => value === key) ?? 'late-dispatch';
  });
  readonly queuePage = computed(
    () => positiveIntegerQueryValue(this.params().get('queue_page')) ?? 1,
  );
  readonly queueKeys = computed(() =>
    OPERATIONS_QUEUE_KEYS.filter(
      (key) =>
        !isReconciliationQueue(key) ||
        this.permissions.has(this.session.admin()?.role, RECONCILIATION_READ_PERMISSIONS[key]),
    ),
  );
  readonly financeQueue = computed(() => isReconciliationQueue(this.queueKey()));
  readonly reconciliation = signal<ReconciliationSelection | null>(null);
  readonly summary = signal<OperationsSummary | null>(null);
  readonly summaryError = signal('');
  readonly queue = signal<Paginated<QueueItem> | null>(null);
  readonly queueLoading = signal(false);
  readonly queueError = signal('');
  private summaryVersion = 0;
  private queueVersion = 0;
  readonly queueColumns = translatedComputed<readonly DataTableColumn<QueueItem>[]>(() => [
    {
      key: 'tenant_name',
      header: this.i18n.instant('operations.store'),
      reference: (row) => ({ type: 'tenant', id: row.tenant_id }),
      referenceName: (row) => row.tenant_name,
    },
    {
      key: 'vendor_name',
      header: this.i18n.instant('operations.vendor'),
      reference: (row) => ({ type: 'vendor', id: row.vendor_id }),
      referenceName: (row) => row.vendor_name,
    },
    {
      key: 'reference',
      header: this.i18n.instant('operations.reference'),
      cell: (row) => row.reference ?? '—',
    },
    { key: 'evidence', header: this.i18n.instant('operations.evidence') },
    { key: 'observed_at', header: this.i18n.instant('operations.observed') },
    { key: 'source', header: this.i18n.instant('operations.sourceRecord') },
  ]);

  constructor() {
    let previousTenant = this.tenantId();
    effect(() => {
      const id = this.tenantId();
      untracked(() => this.loadSummary(id));
    });
    effect(() => {
      const section = this.section();
      const key = this.queueKey();
      const page = this.queuePage();
      const tenant = this.tenantId();
      const selected = untracked(this.reconciliation);
      if (
        selected &&
        (section !== 'queues' || selected.queue !== key || tenant !== previousTenant)
      ) {
        this.reconciliation.set(null);
      }
      previousTenant = tenant;
      if (section === 'queues') untracked(() => this.loadQueue(key, page, tenant));
    });
  }
  count(value: number): string {
    return new Intl.NumberFormat(this.i18n.language()).format(value);
  }
  selectSection(section: OperationsSection): void {
    if (section === 'cod-statements' && !this.canReadCodStatements()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { section: section === 'cases' ? null : section },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  selectQueue(key: QueueKey): void {
    if (!this.queueKeys().includes(key)) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { queue: key, queue_page: 1 },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  openReconciliation(row: QueueItem): void {
    const queue = this.queueKey();
    const tenantId = this.tenantId();
    if (
      !isReconciliationQueue(queue) ||
      !row.case_id ||
      (tenantId !== null && row.tenant_id !== tenantId)
    )
      return;
    this.reconciliation.set({ queue, id: row.case_id, tenantId: row.tenant_id });
  }
  changeQueuePage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { queue_page: page },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  reload(): void {
    this.loadSummary(this.tenantId());
    if (this.section() === 'queues') this.retryQueue();
  }
  retryQueue(): void {
    this.loadQueue(this.queueKey(), this.queuePage(), this.tenantId());
  }
  private loadSummary(tenantId: number | null): void {
    const version = ++this.summaryVersion;
    this.summary.set(null);
    this.summaryError.set('');
    this.api
      .summary(tenantId)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version === this.summaryVersion) this.summary.set(data ?? null);
        },
        error: (error: ApiError) => {
          if (version === this.summaryVersion)
            this.summaryError.set(error.message || 'operations.error');
        },
      });
  }
  private loadQueue(key: QueueKey, page: number, tenantId: number | null): void {
    const version = ++this.queueVersion;
    this.queueLoading.set(true);
    this.queue.set(null);
    this.queueError.set('');
    this.api
      .queue(key, page, tenantId)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.queueVersion) return;
          this.queueLoading.set(false);
          this.queue.set(data ?? null);
          if (data && page > Math.max(1, data.pagination.last_page))
            this.changeQueuePage(Math.max(1, data.pagination.last_page));
        },
        error: (error: ApiError) => {
          if (version !== this.queueVersion) return;
          this.queueLoading.set(false);
          this.queueError.set(error.message || 'operations.error');
        },
      });
  }
}
