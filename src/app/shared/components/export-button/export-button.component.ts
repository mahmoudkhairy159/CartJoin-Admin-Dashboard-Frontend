import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription } from 'rxjs';

import { ExportJobService, ExportJobState } from '@core/api/export-job.service';
import { ApiError } from '@core/models/api-error.model';
import {
  ExportJobDispatch,
  ExportJobStatusResponse,
} from '@domain/models/export-job.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';

/**
 * The transport the host supplies; backed by a feature API service
 * (`AdminsApiService`) so this shared control never touches `HttpClient`.
 */
export interface ExportButtonApi {
  /** Starts the export with the CURRENT list filters so the file matches the screen. */
  start(): Observable<ExportJobDispatch | undefined>;
  status(jobId: string): Observable<ExportJobStatusResponse | undefined>;
  download(jobId: string): Observable<Blob>;
}

@Component({
  selector: 'app-export-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, TranslatePipe],
  template: `
    <span class="export-button">
      @if (state(); as jobState) {
        @switch (jobState.phase) {
          @case ('starting') {
            <span class="export-button__status" data-testid="export-status">
              <span class="export-button__spinner" aria-hidden="true"></span>
              {{ 'export.phase.starting' | translate }}
            </span>
          }
          @case ('polling') {
            <span class="export-button__status" data-testid="export-status">
              <span class="export-button__spinner" aria-hidden="true"></span>
              {{ 'export.phase.polling' | translate }} — {{ statusLabel(jobState) | translate }}
            </span>
          }
          @case ('ready') {
            <app-action-button
              variant="primary"
              icon="ri-download-2-line"
              testId="export-download"
              [disabled]="downloading()"
              (clicked)="download()"
            >
              {{ 'export.actions.download' | translate }}
            </app-action-button>
          }
          @case ('failed') {
            <span
              class="export-button__message"
              role="alert"
              data-testid="export-status"
            >
              {{ failureMessage(jobState) | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-refresh-line"
              testId="export-retry"
              (clicked)="start()"
            >
              {{ 'export.actions.retry' | translate }}
            </app-action-button>
          }
          @case ('expired') {
            <!-- EXPIRED must never render a download link: the file is gone and the
                 link would 404. The server's own message is rendered instead. -->
            <span
              class="export-button__message"
              role="alert"
              data-testid="export-status"
            >
              {{ expiredMessage(jobState) | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-refresh-line"
              testId="export-retry"
              (clicked)="start()"
            >
              {{ 'export.actions.reRun' | translate }}
            </app-action-button>
          }
          @case ('timeout') {
            <span class="export-button__message" data-testid="export-status">
              {{ 'export.phase.timeout' | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-refresh-line"
              testId="export-recheck"
              (clicked)="recheck()"
            >
              {{ 'export.actions.recheck' | translate }}
            </app-action-button>
          }
        }
      } @else {
        <app-action-button
          variant="secondary"
          icon="ri-download-2-line"
          testId="export-start"
          (clicked)="start()"
        >
          {{ 'export.actions.export' | translate }}
        </app-action-button>
      }
    </span>
  `,
  styles: `
    .export-button {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .export-button__status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--paragraphColor);
      font-size: 0.875rem;
    }

    .export-button__message {
      color: var(--dangerColor);
      font-size: 0.875rem;
    }

    .export-button__spinner {
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      border: 2px solid #eef0f7;
      border-top-color: var(--heraBlueColor);
      border-radius: 50%;
      animation: export-button-spin 0.8s linear infinite;
    }

    :host-context(body.dark-theme) .export-button__spinner {
      border-color: #262b33;
    }

    @keyframes export-button-spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .export-button__spinner {
        animation: none;
        border-top-color: var(--heraBlueColor);
        opacity: 0.7;
      }
    }
  `,
})
export class ExportButtonComponent {
  private readonly exportJobService = inject(ExportJobService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private subscription: Subscription | undefined;

  readonly api = input.required<ExportButtonApi>();
  /** Download filename prefix; the job id and `.xlsx` extension are appended. */
  readonly filenamePrefix = input('export');

  readonly state = signal<ExportJobState | null>(null);
  readonly downloading = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => this.subscription?.unsubscribe());
  }

  start(): void {
    this.run(
      this.exportJobService.startAndPoll(
        () => this.api().start(),
        (jobId) => this.api().status(jobId),
        { destroyRef: this.destroyRef },
      ),
    );
  }

  recheck(): void {
    const jobId = this.state()?.jobId;
    if (!jobId) {
      this.start();
      return;
    }

    this.run(
      this.exportJobService.pollStatus(jobId, (id) => this.api().status(id), {
        destroyRef: this.destroyRef,
      }),
    );
  }

  download(): void {
    const jobId = this.state()?.jobId;
    if (!jobId || this.downloading()) {
      return;
    }

    this.downloading.set(true);
    this.api()
      .download(jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloading.set(false);
          this.saveBlob(blob, `${this.filenamePrefix()}_${jobId}.xlsx`);
        },
        error: (error: ApiError) => {
          this.downloading.set(false);
          // A failed download (missing, unowned, unfinished, expired) falls back to
          // the expired treatment: message plus re-run, never a retried dead link.
          this.state.set({
            phase: 'expired',
            jobId,
            message: error.message || 'export.phase.expired',
            error,
          });
        },
      });
  }

  statusLabel(jobState: ExportJobState): string {
    return `export.status.${jobState.status ?? 'QUEUED'}`;
  }

  /** The server's own localized message; only a 429 is replaced with a cooldown hint. */
  failureMessage(jobState: ExportJobState): string {
    if (jobState.error?.statusCode === 429) {
      return 'export.cooldown.message';
    }
    return jobState.message ?? 'errors.generic';
  }

  expiredMessage(jobState: ExportJobState): string {
    return jobState.message ?? 'export.phase.expired';
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    // A leaked object URL pins the whole workbook in memory for the page's
    // lifetime; the download is bound to the URL at click time, so revoke now.
    URL.revokeObjectURL(url);
  }

  private run(states: Observable<ExportJobState>): void {
    this.subscription?.unsubscribe();
    this.subscription = states
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => this.state.set(state));
  }
}
