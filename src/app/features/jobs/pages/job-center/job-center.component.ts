import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';

import {
  JobRegistryAction,
  JobRegistryEntry,
  JobRegistryService,
} from '@core/api/job-registry.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ReportsApiService } from '@features/reports/services/reports-api.service';
import { ReportExportAdapter } from '@features/reports/services/report-export.adapter';
import { isReportType } from '@features/reports/reports.types';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/**
 * The Job Center — every async export/import this **browser session** observed.
 *
 * ## Why it is session-scoped
 *
 * The platform exposes no jobs-list endpoint. Standard export jobs are only
 * addressable by the id returned to the caller (`…/export/{job}/status`), and
 * report exports live in a cache key (`reports:export:{uuid}`) that nothing can
 * enumerate. There is no "my jobs" route on any of the 377 admin endpoints. So
 * this screen shows what this tab dispatched or rechecked, and says so in the
 * UI rather than implying a durable history. A reload starts empty.
 *
 * ## Two job shapes, never merged
 *
 * Rows are a discriminated union on `kind`. `export`/`import` carry the §6.5-A
 * uppercase lifecycle; `report-export` carries the Reports module's lowercase
 * `queued|processing|ready|failed` and a JSON `download_url`. Only report jobs
 * can be re-driven from here, because only they expose a status route that does
 * not need a resource-specific API service — the standard six are re-driven
 * from their own list screen's export button, which owns the filters the file
 * was built from.
 */
@Component({
  selector: 'app-job-center',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    TranslatePipe,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityCardComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './job-center.component.html',
  styleUrl: './job-center.component.scss',
})
export class JobCenterComponent {
  private readonly registry = inject(JobRegistryService);
  private readonly reportExports = inject(ReportExportAdapter);
  private readonly reportsApi = inject(ReportsApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  readonly entries = this.registry.entries;

  readonly columns = translatedComputed<readonly DataTableColumn<JobRegistryEntry>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'resource', header: this.i18n.instant('jobs.columns.resource') },
    { key: 'kind', header: this.i18n.instant('jobs.columns.kind') },
    { key: 'status', header: this.i18n.instant('jobs.columns.status') },
    { key: 'jobId', header: this.i18n.instant('jobs.columns.jobId') },
    { key: 'actions', header: this.i18n.instant('jobs.columns.actions') },
  ]);
  readonly activeCount = this.registry.activeCount;
  readonly downloadingId = signal<string | null>(null);

  /**
   * The polite live-region sentence; recomputed whenever a job moves **and**
   * whenever the catalogue changes, so a language switch does not freeze it.
   */
  readonly liveSummary = translatedComputed(() => {
    const active = this.activeCount();
    return active === 0
      ? this.i18n.instant('jobs.live.idle')
      : this.i18n.instant('jobs.live.active', { count: active });
  });

  actionsFor(entry: JobRegistryEntry): readonly JobRegistryAction[] {
    return this.registry.actionsFor(entry);
  }

  /** Only report jobs can be re-driven from this screen — see the class docs. */
  canDrive(entry: JobRegistryEntry): boolean {
    return entry.kind === 'report-export';
  }

  /**
   * The union's `downloadUrl` lives on the report arm only, and Angular's
   * template type-checker cannot narrow a union through a method call — so the
   * narrowing happens here rather than being asserted away in the template.
   */
  downloadUrlOf(entry: JobRegistryEntry): string | undefined {
    return entry.kind === 'report-export' ? entry.downloadUrl : undefined;
  }

  hasAction(entry: JobRegistryEntry, action: JobRegistryAction): boolean {
    return this.actionsFor(entry).includes(action);
  }

  resourceLabel(entry: JobRegistryEntry): string {
    const key = `jobs.resources.${entry.resourceKey}`;
    const translated = this.i18n.instant(key);
    return translated === key ? entry.resourceKey : translated;
  }

  /**
   * Status copy comes from two disjoint namespaces on purpose: `export.status.*`
   * is keyed by the uppercase §6.5-A names, `reports.export.status.*` by the
   * lowercase report ones. One shared map would have to invent an equivalence
   * (`ready` ≟ `COMPLETED`) that the backend does not make.
   */
  statusKey(entry: JobRegistryEntry): string {
    if (entry.kind === 'report-export') {
      return `reports.export.status.${entry.status ?? 'queued'}`;
    }
    return `export.status.${entry.status ?? 'QUEUED'}`;
  }

  phaseKey(entry: JobRegistryEntry): string {
    return `jobs.phase.${entry.phase}`;
  }

  recheck(entry: JobRegistryEntry): void {
    if (entry.kind !== 'report-export') {
      return;
    }
    const type = entry.resourceKey.replace(/^reports\./, '');
    if (!isReportType(type)) {
      return;
    }

    this.reportExports
      .pollStatus(entry.jobId, type, { destroyRef: this.destroyRef })
      .pipe(takeUntilDestroyed(this.destroyRef))
      // The adapter writes every state straight back into the registry, so the
      // row updates itself; nothing local needs to hold the stream's output.
      .subscribe();
  }

  download(entry: JobRegistryEntry): void {
    if (entry.kind !== 'report-export' || !entry.downloadUrl || this.downloadingId() !== null) {
      return;
    }

    this.downloadingId.set(entry.id);
    this.reportsApi
      .downloadExport(entry.downloadUrl)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloadingId.set(null);
          this.saveBlob(blob, `${entry.resourceKey.replace(/\./g, '_')}_${entry.jobId}.json`);
        },
        error: (error: ApiError) => {
          this.downloadingId.set(null);
          // The file is gone; demote the row to expired so it stops offering a
          // dead link and starts offering a re-run.
          this.registry.recordReportExport({
            jobId: entry.jobId,
            resourceKey: entry.resourceKey,
            phase: 'expired',
            message: error.message || 'reports.export.gone',
          });
        },
      });
  }

  remove(entry: JobRegistryEntry): void {
    this.registry.remove(entry.id);
  }

  clearFinished(): void {
    this.registry.clearFinished();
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
