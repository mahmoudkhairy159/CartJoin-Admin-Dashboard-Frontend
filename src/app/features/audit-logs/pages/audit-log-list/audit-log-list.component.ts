import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { AuditLog } from '@domain/models/audit-log.model';

import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonComponent,
  SyncExportButtonApi,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { syncExportButtonApi } from '@shared/utils/crud-adapters';
import { ListPageController } from '@shared/utils/list-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { AUDIT_LOG_PERMISSIONS } from '../../audit-logs.permissions';
import {
  AUDIT_LOG_FILTER_SPEC,
  AUDIT_LOG_PAGE_SIZE,
  AUDIT_LOG_PAGE_SIZE_OPTIONS,
  AuditLogFilters,
  AuditLogListQuery,
} from '../../models/audit-log-filters.model';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import {
  auditEventVariant,
  auditEventLabel,
  auditDescriptionText,
  auditTypeDestination,
  auditTypeWithId,
  auditTypeLabel,
} from '../../audit-log-display.util';
import { auditLogColumns, auditLogFilters, auditTenantLabel } from '../audit-log-list-view';

/**
 * Cross-tenant audit trail. **Read-only by contract** — the module has three
 * GET routes, no write routes and no FormRequests at all — so there is no
 * create button, no row menu and no destructive action anywhere.
 *
 * Three things this screen deliberately does **not** have:
 *
 * 1. **A tenant filter.** `Admin\AuditLogController` strips `tenant_id` before
 *    filtering. The owning tenant is a column, never a control.
 * 2. **Sort affordances.** `getAllForAdmin()` pins `orderByDesc('created_at')`,
 *    so `sortableColumns` stays empty and the component exposes no `applySort`.
 * 3. **A file-download export.** `GET /audit-logs/export` streams an `.xlsx`
 *    for the current filters (C4 pattern B) — `<app-export-button mode="sync">`.
 */
@Component({
  selector: 'app-audit-log-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    HasPermissionDirective,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './audit-log-list.component.html',
  styleUrl: './audit-log-list.component.scss',
})
export class AuditLogListComponent implements OnInit {
  readonly tenantScope = inject(TenantScopeService);
  private readonly api = inject(AuditLogsApiService);
  readonly auditQueuePermission = 'reports.export' as const;
  readonly auditQueueBusy = signal(false);
  readonly auditQueueStatus = signal<'queued' | 'error' | null>(null);

  queueAuditExport(from: string, to: string, tenantId?: string): void {
    const query = this.filterQuery();
    const params: Record<string, string | number> = { from, to };
    if (tenantId) params['tenantId'] = tenantId;
    for (const key of ['event', 'subjectType', 'subjectId', 'causerType', 'causerId']) {
      const value = query[key];
      if (typeof value === 'string' || typeof value === 'number') params[key] = value;
    }
    this.auditQueueBusy.set(true);
    this.auditQueueStatus.set(null);
    this.api
      .queueExport(params)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.auditQueueBusy.set(false)),
      )
      .subscribe({
        next: (result) => this.auditQueueStatus.set(result?.job_id ? 'queued' : 'error'),
        error: () => this.auditQueueStatus.set('error'),
      });
  }

  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = AUDIT_LOG_PERMISSIONS;
  readonly pageSizeOptions = AUDIT_LOG_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = AUDIT_LOG_PAGE_SIZE;
  /** C4 pattern B: `GET /audit-logs/export` streams the workbook for the current filters. */
  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.query());

  private list!: ListPageController<AuditLog, AuditLogFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<AuditLog, AuditLogFilters>(
      {
        fetch: (query: AuditLogListQuery) => this.api.listRecords(query),
        filters: AUDIT_LOG_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly columns = translatedComputed(() =>
    auditLogColumns(this.i18n, this.locale, this.tenantLookup).filter(
      (column) =>
        column.key !== 'description' ||
        this.page()?.items.some((row) => auditDescriptionText(this.i18n, row)),
    ),
  );
  readonly filterDefinitions = translatedComputed(() => auditLogFilters(this.i18n));

  eventVariant = auditEventVariant;

  eventLabel(row: AuditLog): string {
    return auditEventLabel(this.i18n, row.event);
  }

  descriptionText(row: AuditLog): string {
    return auditDescriptionText(this.i18n, row);
  }

  logNameText(row: AuditLog): string {
    return row.log_name?.trim() || this.emptyValue();
  }

  /** Never the raw FQCN — basename → translated or humanized label, plus the id. */
  subjectKind(row: AuditLog): string {
    return auditTypeLabel(this.i18n, row.subject_type);
  }
  causerKind(row: AuditLog): string {
    return auditTypeLabel(this.i18n, row.causer_type);
  }

  subjectLabel(row: AuditLog): string {
    return auditTypeWithId(this.i18n, row.subject_type, row.subject_id);
  }

  causerLabel(row: AuditLog): string {
    return auditTypeWithId(this.i18n, row.causer_type, row.causer_id);
  }

  subjectDestination(row: AuditLog) {
    return auditTypeDestination(row.subject_type);
  }

  causerDestination(row: AuditLog) {
    return auditTypeDestination(row.causer_type);
  }

  tenantName(row: AuditLog): string {
    return auditTenantLabel(this.i18n, this.tenantLookup, row);
  }

  recordedAt(row: AuditLog): string {
    return this.columnCell('created_at', row);
  }

  emptyValue(): string {
    return this.i18n.instant('auditLogs.emptyValue');
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  /** Row destination for the shared table (the view action is not permission-gated here). */
  readonly rowLinkFor = (row: AuditLog): (string | number)[] => this.detailLink(row);

  detailLink(row: AuditLog): (string | number)[] {
    return ['/audit-logs', row.id];
  }

  private columnCell(key: string, row: AuditLog): string {
    const column = this.columns().find((candidate) => candidate.key === key);
    return String(column?.cell?.(row) ?? this.emptyValue());
  }
}
