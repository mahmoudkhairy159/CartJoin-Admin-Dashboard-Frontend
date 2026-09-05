import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { AuditLog } from '@domain/models/audit-log.model';

import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { AUDIT_LOG_PERMISSIONS } from '../../audit-logs.permissions';
import {
  AUDIT_LOG_EXPORT_ROW_CAP,
  AUDIT_LOG_FILTER_SPEC,
  AUDIT_LOG_PAGE_SIZE,
  AUDIT_LOG_PAGE_SIZE_OPTIONS,
  AuditLogFilters,
  AuditLogListQuery,
} from '../../models/audit-log-filters.model';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import {
  auditEventVariant,
  auditTypeDestination,
  auditTypeWithId,
} from '../../audit-log-display.util';
import { auditLogColumns, auditLogFilters, auditTenantLabel } from '../audit-log-list-view';

/** Lifecycle of the capped JSON fetch behind the "load matching entries" action. */
type ExportLoadState = 'idle' | 'loading' | 'ready' | 'error';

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
 * 3. **A file-download export.** `GET /audit-logs/export` returns JSON in the
 *    ordinary envelope, capped at 10,000 rows — see {@link loadExportRows}.
 */
@Component({
  selector: 'app-audit-log-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatTooltipModule,
    HasPermissionDirective,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './audit-log-list.component.html',
  styleUrl: './audit-log-list.component.scss',
})
export class AuditLogListComponent implements OnInit {
  private readonly api = inject(AuditLogsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = AUDIT_LOG_PERMISSIONS;
  readonly pageSizeOptions = AUDIT_LOG_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = AUDIT_LOG_PAGE_SIZE;
  readonly exportRowCap = AUDIT_LOG_EXPORT_ROW_CAP;

  private list!: ListPageController<AuditLog, AuditLogFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<AuditLog, AuditLogFilters>(
      {
        fetch: (query: AuditLogListQuery) => this.api.listRecords(query),
        filters: AUDIT_LOG_FILTER_SPEC,
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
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
    auditLogColumns(this.i18n, this.locale, this.tenantLookup),
  );
  readonly filterDefinitions = translatedComputed(() => auditLogFilters(this.i18n));

  eventVariant = auditEventVariant;

  eventLabel(row: AuditLog): string {
    return row.event?.trim() || this.emptyValue();
  }

  descriptionText(row: AuditLog): string {
    return row.description?.trim() || row.event?.trim() || this.emptyValue();
  }

  logNameText(row: AuditLog): string {
    return row.log_name?.trim() || this.emptyValue();
  }

  /** Never the raw FQCN — basename → translated or humanized label, plus the id. */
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
    this.resetExport();
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
    this.resetExport();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: AuditLog): (string | number)[] {
    return ['/audit-logs', row.id];
  }

  // --- The export that isn't a download (AUDIT-OPEN-1) ----------------------

  readonly exportState = signal<ExportLoadState>('idle');
  readonly exportRows = signal<readonly AuditLog[]>([]);
  readonly exportErrorMessage = signal('errors.generic');

  /** True once the response filled the server's 10,000-row cap exactly. */
  readonly exportHitCap = computed(() => this.exportRows().length >= this.exportRowCap);

  /**
   * `GET /audit-logs/export` re-runs the current filters, caps at 10,000 rows
   * and returns **JSON in the ordinary envelope** — no CSV, no stream, no job,
   * no `Content-Disposition`. `<app-export-button>` speaks the two patterns
   * the plan §6.5 documents and neither one fits, so this screen offers the
   * only honest affordance: load the matching entries, say how many arrived
   * and whether the cap was hit, and let the operator save them **from the
   * browser** if they want a file. There is no server-side file to link to.
   */
  loadExportRows(): void {
    this.exportState.set('loading');
    this.api
      .loadExportRows(this.query())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.exportRows.set(rows);
          this.exportState.set('ready');
        },
        error: (error: ApiError) => {
          this.exportErrorMessage.set(error.message || 'errors.generic');
          this.exportState.set('error');
        },
      });
  }

  /**
   * Serializes the already-loaded rows in the browser. Named "save" rather
   * than "download" everywhere in the copy: nothing is fetched here, the file
   * is produced client-side from data that is already on the page.
   */
  saveLoadedRows(): void {
    const rows = this.exportRows();
    if (rows.length === 0) {
      return;
    }

    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    // The download binds to the URL at click time; revoking now avoids pinning
    // up to 10,000 serialized rows in memory for the page's lifetime.
    URL.revokeObjectURL(url);
  }

  /** A filter change invalidates a loaded set, so it is dropped rather than left stale. */
  resetExport(): void {
    this.exportState.set('idle');
    this.exportRows.set([]);
  }

  private columnCell(key: string, row: AuditLog): string {
    const column = this.columns().find((candidate) => candidate.key === key);
    return String(column?.cell?.(row) ?? this.emptyValue());
  }
}
