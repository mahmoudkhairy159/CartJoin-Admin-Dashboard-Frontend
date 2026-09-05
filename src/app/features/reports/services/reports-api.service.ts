import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { backgroundPollContext } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ReportExportStatus } from '@core/api/job-registry.service';
import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';
import { ApiError } from '@core/models/api-error.model';
import { environment } from '../../../../environments/environment';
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
 * `GET /reports/exports/{jobId}` — the cache entry, verbatim.
 *
 * `status` is a **lowercase plain string**, deliberately not
 * {@link import('@domain/models/export-job.model').ExportJobStatus}: the two
 * lifecycles share no vocabulary (`ready` vs `COMPLETED`) and the report one has
 * no `EXPIRED` at all. Coercing them would make `parseExportJobStatus` throw on
 * every poll.
 */
export interface ReportExportStatusResponse {
  status: ReportExportStatus;
  actor_type: string;
  actor_id: number;
  /** Present only when `ready`. Points at a **JSON** file, never a spreadsheet. */
  download_url?: string;
  /** Present only when `ready`; the job dies 24h after dispatch. */
  expires_at?: string;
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
 * `X-Tenant-ID` is never set, and there is no `tenantId` query parameter on any
 * of the three routes: the admin controller passes `$tenantId = null` into the
 * service, so every figure is platform-wide by construction.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);
  private readonly storage = inject(TokenStorage);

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
   * Fetches the finished export. It is a **JSON** file written to the local
   * disk (`reports/{jobId}.json`), served from the API host but *outside*
   * `/api/admin/v1` — so the auth interceptor's `isApiRequest` gate does not
   * match it and the bearer token has to be attached here.
   *
   * The credential is attached **only** when `download_url` resolves to the
   * configured API origin. The URL comes from our own API today, but a blind
   * `Authorization` on whatever host a payload names is exactly the leak
   * `isApiRequest` exists to prevent; this keeps that property.
   *
   * The credential is read exactly the way `authTokenInterceptor` reads it —
   * the in-memory session first, then `TokenStorage`. The store's signal is
   * empty until the session hydrates, so reading it alone would send an
   * unauthenticated download (and take a 401) whenever an operator restored a
   * ready export straight after a reload.
   */
  downloadExport(downloadUrl: string): Observable<Blob> {
    const resolved = resolveDownloadUrl(downloadUrl);
    const credential = this.session.credential() ?? this.storage.read();
    const headers =
      credential && isSameOriginAsApi(resolved)
        ? { Authorization: `Bearer ${credential.token}` }
        : undefined;

    return this.api.getBlob(resolved, { headers });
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

export function parseReportExportDispatch(value: unknown): ReportExportDispatch {
  if (!isRecord(value) || typeof value['job_id'] !== 'string') {
    throw new Error('Invalid report export dispatch payload');
  }
  return { job_id: value['job_id'] };
}

export function parseReportExportStatus(value: unknown): ReportExportStatusResponse {
  if (!isRecord(value)) {
    throw new Error('Invalid report export status payload');
  }

  return {
    status: parseReportExportStatusValue(value['status']),
    actor_type: typeof value['actor_type'] === 'string' ? value['actor_type'] : '',
    actor_id: typeof value['actor_id'] === 'number' ? value['actor_id'] : 0,
    download_url: typeof value['download_url'] === 'string' ? value['download_url'] : undefined,
    expires_at: typeof value['expires_at'] === 'string' ? value['expires_at'] : undefined,
  };
}

/** Lowercase, four values, no `expired` — expiry is a 404, not a status. */
export function parseReportExportStatusValue(value: unknown): ReportExportStatus {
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

/**
 * `Storage::disk('local')->url()` yields a **root-relative** path
 * (`/storage/reports/{jobId}.json`). Handing that to `ApiClient` unchanged would
 * see it prefixed with the API root and fetched from
 * `/api/admin/v1/storage/reports/…`, which does not exist — the file is served
 * from the API *host*, not from under the versioned API path. So a relative URL
 * is resolved against the API origin here, and an already-absolute one is left
 * exactly as the payload gave it.
 */
function resolveDownloadUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  const origin = apiOrigin();
  return origin ? new URL(url, origin).toString() : url;
}

function isSameOriginAsApi(url: string): boolean {
  const origin = apiOrigin();
  if (!origin) {
    return false;
  }
  try {
    return new URL(url, origin).origin === origin;
  } catch {
    return false;
  }
}

/**
 * The configured API origin. `apiBaseUrl` is relative in production (same
 * origin as the app) and absolute in development (a different port), so it is
 * resolved the same way `core/interceptors/api-request.ts` resolves it.
 */
function apiOrigin(): string | null {
  const base = typeof location === 'undefined' ? 'https://localhost' : location.origin;
  try {
    return new URL(environment.apiBaseUrl, base).origin;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
