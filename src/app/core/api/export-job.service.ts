import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Observable,
  catchError,
  concat,
  defer,
  map,
  of,
  switchMap,
  take,
  takeWhile,
  timer,
} from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import {
  ExportJobDispatch,
  ExportJobPhase,
  ExportJobStatus,
  ExportJobStatusResponse,
  ImportPreviewDispatch,
  TERMINAL_EXPORT_STATUSES,
} from '@domain/models/export-job.model';

export const EXPORT_JOB_POLL_INTERVAL_MS = 3_000;
export const EXPORT_JOB_MAX_POLLS = 40;

export interface ExportJobPollOptions {
  destroyRef?: DestroyRef;
  intervalMs?: number;
  maxPolls?: number;
}

export interface ExportJobState {
  phase: ExportJobPhase;
  jobId?: string;
  status?: ExportJobStatus;
  dispatch?: ExportJobDispatch | ImportPreviewDispatch;
  response?: ExportJobStatusResponse;
  pollCount?: number;
  message?: string;
  error?: ApiError;
}

type StatusRequest = (jobId: string) => Observable<ExportJobStatusResponse | undefined>;
type DispatchRequest = () => Observable<ExportJobDispatch | ImportPreviewDispatch | undefined>;

@Injectable({ providedIn: 'root' })
export class ExportJobService {
  private readonly destroyRef = inject(DestroyRef);

  startAndPoll(
    startRequest: DispatchRequest,
    statusRequest: StatusRequest,
    options: ExportJobPollOptions = {},
  ): Observable<ExportJobState> {
    return concat(
      of({ phase: 'starting' } satisfies ExportJobState),
      defer(startRequest).pipe(
        switchMap((dispatch) => {
          if (!dispatch) {
            return of({ phase: 'failed', message: 'errors.generic' } satisfies ExportJobState);
          }

          return concat(
            of({
              phase: 'polling',
              jobId: dispatch.job_id,
              status: dispatch.status,
              dispatch,
              pollCount: 0,
            } satisfies ExportJobState),
            this.pollStatus(dispatch.job_id, statusRequest, options),
          );
        }),
        catchError((error: unknown) => of(this.toErrorState(error))),
      ),
    ).pipe(takeUntilDestroyed(options.destroyRef ?? this.destroyRef));
  }

  pollStatus(
    jobId: string,
    statusRequest: StatusRequest,
    options: ExportJobPollOptions = {},
  ): Observable<ExportJobState> {
    const intervalMs = options.intervalMs ?? EXPORT_JOB_POLL_INTERVAL_MS;
    const maxPolls = options.maxPolls ?? EXPORT_JOB_MAX_POLLS;

    return timer(0, intervalMs).pipe(
      take(maxPolls),
      switchMap((_, index) =>
        statusRequest(jobId).pipe(
          map((response) => this.toStatusState(jobId, response, index + 1, maxPolls)),
          catchError((error: unknown) => of(this.toErrorState(error, jobId, index + 1))),
        ),
      ),
      takeWhile((state) => state.phase === 'polling', true),
      takeUntilDestroyed(options.destroyRef ?? this.destroyRef),
    );
  }

  private toStatusState(
    jobId: string,
    response: ExportJobStatusResponse | undefined,
    pollCount: number,
    maxPolls: number,
  ): ExportJobState {
    if (!response) {
      return { phase: 'failed', jobId, pollCount, message: 'errors.generic' };
    }

    if (response.status === 'COMPLETED') {
      return {
        phase: 'ready',
        jobId,
        status: response.status,
        response,
        pollCount,
      };
    }

    if (response.status === 'FAILED') {
      return {
        phase: 'failed',
        jobId,
        status: response.status,
        response,
        pollCount,
        message: response.error,
      };
    }

    if (response.status === 'EXPIRED') {
      return {
        phase: 'expired',
        jobId,
        status: response.status,
        response,
        pollCount,
      };
    }

    if (pollCount >= maxPolls) {
      return {
        phase: 'timeout',
        jobId,
        status: response.status,
        response,
        pollCount,
      };
    }

    return {
      phase: 'polling',
      jobId,
      status: response.status,
      response,
      pollCount,
    };
  }

  private toErrorState(error: unknown, jobId?: string, pollCount?: number): ExportJobState {
    const apiError = isApiError(error)
      ? error
      : {
          statusCode: 0,
          message: error instanceof Error ? error.message : 'errors.generic',
        };

    if (jobId !== undefined && pollCount !== undefined) {
      return {
        phase: 'expired',
        jobId,
        pollCount,
        message: apiError.message,
        error: apiError,
      };
    }

    return {
      phase: 'failed',
      jobId,
      pollCount,
      message: apiError.message,
      error: apiError,
    };
  }
}

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { statusCode?: unknown }).statusCode === 'number' &&
    typeof (value as { message?: unknown }).message === 'string'
  );
}

export function isTerminalExportStatus(status: ExportJobStatus): boolean {
  return (TERMINAL_EXPORT_STATUSES as readonly ExportJobStatus[]).includes(status);
}
