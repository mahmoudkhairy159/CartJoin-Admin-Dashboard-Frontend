import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Observable,
  TimeoutError,
  catchError,
  concat,
  defer,
  exhaustMap,
  map,
  merge,
  of,
  switchMap,
  take,
  takeWhile,
  tap,
  timeout,
  timer,
} from 'rxjs';

import {
  JobRegistryService,
  ReportExportPhase,
  ReportExportStatus,
} from '@core/api/job-registry.service';
import { ApiError } from '@core/models/api-error.model';
import { ReportQuery, ReportType } from '../reports.types';
import {
  REPORT_EXPORT_GONE,
  ReportExportStatusResponse,
  ReportsApiService,
} from './reports-api.service';

export const REPORT_EXPORT_POLL_INTERVAL_MS = 3_000;
export const REPORT_EXPORT_MAX_POLLS = 40;
export const REPORT_EXPORT_REQUEST_TIMEOUT_MS = 15_000;

/**
 * The Reports module's own export lifecycle — the plan's **third** export
 * variant, kept deliberately separate from `ExportJobService`.
 *
 * It differs from the §6.5-A state machine in four ways that make sharing code
 * actively wrong rather than merely inconvenient:
 *
 * | | §6.5-A (Admins, Users, …) | Reports |
 * |---|---|---|
 * | status values | `QUEUED PROCESSING COMPLETED FAILED EXPIRED` | `queued processing ready failed` |
 * | expiry | an explicit `EXPIRED` status | a **404** — the row is simply gone |
 * | download | `GET …/export/{job}/download`, a spreadsheet | `GET reports/exports/{jobId}/download`, a private JSON file |
 * | ownership | permission-gated | the status route is auth-only; `actor_id` mismatch ⇒ 404 |
 *
 * So `parseExportJobStatus` would throw on the very first poll, and
 * `ExportJobService`'s `EXPIRED` branch would never fire. This adapter keeps the
 * report shape end to end and mirrors each state into the Job Center as a
 * `report-export` entry — a distinct arm of the registry's discriminated union,
 * never coerced into the standard one. The download is addressed by **job id**
 * on the fixed authenticated path; the status payload carries no URL to follow.
 */
export interface ReportExportState {
  phase: ReportExportPhase;
  jobId?: string;
  status?: ReportExportStatus;
  response?: ReportExportStatusResponse;
  expiresAt?: string;
  pollCount?: number;
  /** An i18n key or a server message; never a fabricated sentence. */
  message?: string;
  error?: ApiError;
}

export interface ReportExportOptions {
  destroyRef?: DestroyRef;
  intervalMs?: number;
  maxPolls?: number;
}

@Injectable({ providedIn: 'root' })
export class ReportExportAdapter {
  private readonly api = inject(ReportsApiService);
  private readonly registry = inject(JobRegistryService);
  private readonly destroyRef = inject(DestroyRef);

  /** `POST /reports/{type}/export`, then poll until a terminal phase. */
  startAndPoll(
    type: ReportType,
    query: ReportQuery,
    options: ReportExportOptions = {},
  ): Observable<ReportExportState> {
    return concat(
      of<ReportExportState>({ phase: 'starting' }),
      defer(() => this.api.startExport(type, query)).pipe(
        switchMap((dispatch) =>
          concat(
            of<ReportExportState>({
              phase: 'polling',
              jobId: dispatch.job_id,
              status: 'queued',
              pollCount: 0,
            }),
            this.pollStatus(dispatch.job_id, type, options),
          ),
        ),
        catchError((error: unknown) => of(this.toErrorState(error))),
      ),
    ).pipe(this.register(type), takeUntilDestroyed(options.destroyRef ?? this.destroyRef));
  }

  /**
   * Resumes polling a known job id — the Job Center's "check status" action.
   *
   * A 404 mid-poll is **not** a transport failure: it is how expiry, a wrong
   * owner and an unknown id all present. It terminates the stream as `expired`
   * with a re-run action, and never as a retryable error.
   */ pollStatus(
    jobId: string,
    type: ReportType,
    options: ReportExportOptions = {},
  ): Observable<ReportExportState> {
    const intervalMs = options.intervalMs ?? REPORT_EXPORT_POLL_INTERVAL_MS;
    const maxPolls = options.maxPolls ?? REPORT_EXPORT_MAX_POLLS;

    const polls = timer(0, intervalMs).pipe(
      take(maxPolls),
      exhaustMap((_, index) =>
        this.api.exportStatus(jobId).pipe(
          timeout(REPORT_EXPORT_REQUEST_TIMEOUT_MS),
          map((response) => toStatusState(jobId, response, index + 1, maxPolls)),
          catchError((error: unknown) => of(this.toErrorState(error, jobId, index + 1))),
        ),
      ),
    );
    // Keep a finite deadline even when slow requests make exhaustMap skip
    // timer ticks and the final response still says "processing".
    const deadline = timer(intervalMs * maxPolls + REPORT_EXPORT_REQUEST_TIMEOUT_MS).pipe(
      map((): ReportExportState => ({
        phase: 'timeout',
        jobId,
        message: 'reports.export.phase.timeout',
      })),
    );

    return merge(polls, deadline).pipe(
      takeWhile((state) => state.phase === 'polling', true),
      this.register(type),
      takeUntilDestroyed(options.destroyRef ?? this.destroyRef),
    );
  }

  /** Mirrors every state into the Job Center in the report-specific shape. */
  private register(
    type: ReportType,
  ): (source: Observable<ReportExportState>) => Observable<ReportExportState> {
    return (source) =>
      source.pipe(
        tap((state) => {
          if (!state.jobId) {
            return;
          }
          this.registry.recordReportExport({
            jobId: state.jobId,
            resourceKey: `reports.${type}`,
            phase: state.phase,
            status: state.status,
            expiresAt: state.expiresAt,
            message: state.message,
          });
        }),
      );
  }

  private toErrorState(error: unknown, jobId?: string, pollCount?: number): ReportExportState {
    if (error instanceof TimeoutError) {
      return { phase: 'timeout', jobId, pollCount, message: 'reports.export.phase.timeout' };
    }
    const apiError = toApiError(error);

    // 404 is the module's expiry/ownership signal, whether it arrives on the
    // first poll or the fortieth. Offer a re-run, never a dead download link.
    if (apiError.statusCode === 404) {
      return {
        phase: 'expired',
        jobId,
        pollCount,
        message: REPORT_EXPORT_GONE,
        error: apiError,
      };
    }

    return {
      phase: 'failed',
      jobId,
      pollCount,
      message: apiError.message || 'errors.generic',
      error: apiError,
    };
  }
}

function toStatusState(
  jobId: string,
  response: ReportExportStatusResponse,
  pollCount: number,
  maxPolls: number,
): ReportExportState {
  if (response.status === 'ready') {
    return {
      phase: 'ready',
      jobId,
      status: response.status,
      response,
      expiresAt: response.expires_at,
      pollCount,
    };
  }

  if (response.status === 'failed') {
    return {
      phase: 'failed',
      jobId,
      status: response.status,
      response,
      pollCount,
      // A server `reason` gets its own key (`definition_changed`,
      // `access_revoked`); anything else falls back to the generic copy.
      message: response.reason
        ? `reports.export.reason.${response.reason}`
        : 'reports.export.failed',
    };
  }

  if (pollCount >= maxPolls) {
    return { phase: 'timeout', jobId, status: response.status, response, pollCount };
  }

  return { phase: 'polling', jobId, status: response.status, response, pollCount };
}

function toApiError(error: unknown): ApiError {
  if (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number' &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return error as ApiError;
  }

  return {
    statusCode: 0,
    message: error instanceof Error ? error.message : 'errors.generic',
  };
}
