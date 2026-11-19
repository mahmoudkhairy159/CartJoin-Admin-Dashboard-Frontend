import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { backgroundPollContext } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ReportExportStatus } from '@core/api/job-registry.service';
import { ApiError } from '@core/models/api-error.model';
import { validJobId } from '../cohorts/cohort.model';
import {
  ReportQuery,
  ReportResponse,
  ReportType,
  isReportType,
  isValidReportRange,
  parseReportResponse,
} from '../reports.types';

/** `POST /reports/{type}/export` → `{ job_id }`. Nothing else is in the body. */
export interface ReportExportDispatch {
  job_id: string;
}

/**
 * `GET /reports/exports/{jobId}` — the durable export row, verbatim.
 *
 * `status` is a **lowercase plain string**, deliberately not
 * {@link import('@domain/models/export-job.model').ExportJobStatus}: the two
 * lifecycles share no vocabulary (`ready` vs `COMPLETED`) and the report one has
 * no `EXPIRED` at all. Coercing them would make `parseExportJobStatus` throw on
 * every poll.
 *
 * There is **no `download_url`** on this contract. The durable export is a
 * private artifact served through `GET reports/exports/{jobId}/download` under
 * the same authenticated API (`auth:admin-api` + `permission:reports.export`),
 * so the client composes that fixed path from the job id — it never follows a
 * URL the payload names.
 */
export interface ReportExportStatusResponse {
  status: ReportExportStatus;
  actor_type: string;
  actor_id: number;
  /** Present only when `ready`; the artifact dies 24h after dispatch. */
  expires_at?: string;
  /** Present only when `failed` — a server reason (`definition_changed`, `access_revoked`). */
  reason?: string;
}

/**
 * A 404 from the status route. Three causes are indistinguishable by design —
 * the cache key expired, it never existed, or it belongs to another admin —
 * and all three mean the same thing to the operator: run it again.
 */
export const REPORT_EXPORT_GONE = 'reports.export.gone';

/**
 * `Modules/Reports/routes/admin-api.php` — three routes, verified verbatim:
 *
 * ```php
 * Route::get ('reports/{type}',          'show');
 * Route::post('reports/{type}/export',   'export');
 * Route::get ('reports/exports/{jobId}', 'exportStatus');
 * ```
 *
 * Deliberately **not** a {@link import('@core/api/crud-api.service').CrudApiService}:
 * there is no list, no show-by-id, no create/update/destroy, no
 * `list-dropdown`, and the export lifecycle is the plan's *third* variant —
 * `startExport`/`exportStatus`/`downloadExport` from the base class would all
 * point at endpoints that do not exist here.
 *
 * The tenant scope interceptor supplies the platform-admin `?tenantId=` query
 * filter to report snapshot reads and export enqueue only. Status and download
 * are actor-scoped by job id: the filter frozen at enqueue authorizes the
 * artifact server-side, so the current scope is never re-attached to those
 * requests and must reset this screen's UI instead.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly api = inject(ApiClient);

  /**
   * `GET /reports/{type}` — a synchronous snapshot read.
   *
   * Never 404s and never throws for a missing snapshot: an unavailable report
   * is a 200 whose body says so, surfaced as
   * `{ available: false, reason }` rather than an error.
   */
  read(type: ReportType, query: ReportQuery = {}): Observable<ReportResponse> {
    const rejection = this.reject<ReportResponse>(type, query);
    if (rejection) {
      return rejection;
    }

    return this.api
      .get<unknown>(`reports/${type}`, { params: toQueryParams(reportParams(query)) })
      .pipe(map((value) => parseReportResponse(value, type)));
  }

  /** `POST /reports/{type}/export` — queues an `ExportReportJob` on the `exports` queue. */
  startExport(type: ReportType, query: ReportQuery = {}): Observable<ReportExportDispatch> {
    const rejection = this.reject<ReportExportDispatch>(type, query);
    if (rejection) {
      return rejection;
    }

    return this.api
      .post<unknown>(`reports/${type}/export`, undefined, {
        params: toQueryParams(reportParams(query)),
      })
      .pipe(map(parseReportExportDispatch));
  }

  /**
   * `GET /reports/exports/{jobId}` — the poll. Opted out of the global loading
   * bar: a 3-second background poll must not drive the app-wide indicator.
   */
  exportStatus(jobId: string): Observable<ReportExportStatusResponse> {
    return this.api
      .get<unknown>(`reports/exports/${encodeURIComponent(jobId)}`, {
        context: backgroundPollContext(),
      })
      .pipe(map(parseReportExportStatus));
  }

  /**
   * `GET /reports/exports/{jobId}/download` — the private artifact.
   *
   * The download route lives **inside** `/api/admin/v1`, guarded by
   * `auth:admin-api` + `permission:reports.export`, and streams a private
   * `Cache-Control: no-store` JSON attachment. Because the path is fixed and
   * composed here from the job id, the request goes out through the ordinary
   * client/interceptor pair: same-origin guard, bearer token, no server-named
   * URL is ever fetched, and no public anchor is ever rendered. Expiry,
   * another actor's job, or a deleted tenant scope all answer **404**; a
   * missing permission answers **403**.
   *
   * A non-UUID job id can only be a client bug or tampering, so it is rejected
   * before a request is issued — the same boundary `CohortApiService` draws
   * (the backend `whereUuid` would 404 it anyway).
   */
  download(jobId: string): Observable<Blob> {
    return this.api.getBlob(`reports/exports/${this.id(jobId)}/download`);
  }

  private id(value: string): string {
    if (!validJobId(value)) {
      throw new Error('Invalid report export job reference');
    }
    return encodeURIComponent(value);
  }

  /**
   * Client-side gate shared by the two permission-bearing routes.
   *
   * The type check is not defensive politeness: an unknown type answers 200
   * with `available:false`, identical to a real report awaiting its nightly
   * snapshot, so only this check can tell the two apart. The range check
   * mirrors `abort_unless(... $start <= $end, 422)`.
   */
  private reject<T>(type: string, query: ReportQuery): Observable<T> | null {
    if (!isReportType(type)) {
      return throwError(() => unknownReportError(type));
    }
    if (!isValidReportRange(query.from, query.to)) {
      return throwError(() => invalidRangeError());
    }
    return null;
  }
}

/** Only `period`/`from`/`to` are ever serialized — the controller reads nothing else. */
function reportParams(query: ReportQuery): Record<string, string | undefined> {
  return {
    period: query.period,
    from: query.from,
    to: query.to,
  };
}

function parseReportExportDispatch(value: unknown): ReportExportDispatch {
  if (!isRecord(value) || typeof value['job_id'] !== 'string') {
    throw new Error('Invalid report export dispatch payload');
  }
  return { job_id: value['job_id'] };
}

function parseReportExportStatus(value: unknown): ReportExportStatusResponse {
  if (!isRecord(value)) {
    throw new Error('Invalid report export status payload');
  }

  return {
    status: parseReportExportStatusValue(value['status']),
    actor_type: typeof value['actor_type'] === 'string' ? value['actor_type'] : '',
    actor_id: typeof value['actor_id'] === 'number' ? value['actor_id'] : 0,
    expires_at: typeof value['expires_at'] === 'string' ? value['expires_at'] : undefined,
    reason: typeof value['reason'] === 'string' ? value['reason'] : undefined,
  };
}

/** Lowercase, four values, no `expired` — expiry is a 404, not a status. */
function parseReportExportStatusValue(value: unknown): ReportExportStatus {
  if (value === 'queued' || value === 'processing' || value === 'ready' || value === 'failed') {
    return value;
  }
  throw new Error(`Invalid report export status: ${String(value)}`);
}

function unknownReportError(type: string): ApiError {
  return { statusCode: 404, message: 'reports.errors.unknownType', errors: { type: [type] } };
}

function invalidRangeError(): ApiError {
  return {
    statusCode: 422,
    message: 'reports.errors.invalidRange',
    errors: { from: ['reports.errors.invalidRange'] },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
