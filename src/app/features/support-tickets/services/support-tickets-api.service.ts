import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { FormWriteOptions } from '@shared/forms/form-write-options';
import { Paginated } from '@core/models/paginated.model';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { SupportTicketListQuery } from '../models/support-ticket-filters.model';
import { SupportTicketUpdatePayload } from '../models/support-ticket-payload.model';
import { supportTicketExportParams, supportTicketListParams } from './support-ticket-query.util';

/**
 * `Modules/SupportTicket/routes/admin-api.php:14-23` — five registrations, but
 * only **four operations**:
 *
 * ```php
 * Route::get   ('/',       'index');   // support-tickets.show
 * Route::get   ('/export', 'export');  // support-tickets.export   (SYNCHRONOUS)
 * Route::get   ('/{id}',   'show')  ->whereNumber('id');
 * Route::put   ('/{id}',   'update')->whereNumber('id');   // support-tickets.update
 * Route::patch ('/{id}',   'update')->whereNumber('id');   // ← same method, same FormRequest
 * ```
 *
 * The `PUT` and `PATCH` lines point at the **same controller method and the
 * same FormRequest**, every rule of which is `sometimes`/`nullable` — so the
 * two verbs behave identically and both are partial updates. This service picks
 * **`PUT`**, the named route, and uses it everywhere; `PATCH` is not modelled
 * as a distinct operation because it is not one.
 *
 * This is **not** `Route::apiResource`: `store` and `destroy` do not exist, and
 * neither does `list-dropdown`, an import, a bulk action, or any
 * message/reply/attachment endpoint (Constraint 6). Every inherited
 * `CrudApiService` method with no route behind it is disabled below so a
 * component cannot reach a 404/405 by autocomplete.
 */
@Injectable({ providedIn: 'root' })
export class SupportTicketsApiService extends CrudApiService<SupportTicket> {
  private readonly session = inject(SessionStore);
  /** No `POST /support-tickets` and no `DELETE /support-tickets/{id}` exist. */
  override readonly create = undefined as never;
  override readonly destroy = undefined as never;
  /** No `toggle-is-active`, and — critically — no multipart update to spoof. */
  override readonly toggleActive = undefined as never;
  override readonly updateMultipart = undefined as never;
  /**
   * The generic `update()` is replaced by {@link updateTicket}: the base
   * signature promises a `TResource` back, and this endpoint returns none.
   */
  override readonly update = undefined as never;
  /** The export is synchronous: no job, no polling, no download endpoint (C4 pattern B). */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  /** No import surface at all. */
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;
  /** No `GET /support-tickets/list-dropdown`. */
  override readonly listDropdown = undefined as never;

  constructor() {
    const api = inject(ApiClient);

    super(api, 'support-tickets');
  }

  override show(id: number): Observable<SupportTicket | undefined> {
    return super.show(id).pipe(
      switchMap((ticket) => {
        if (!ticket?.unread || !ticket.latest_message_id) return of(ticket);
        return this.api
          .put<boolean>(`${this.resourcePath}/${id}/read`, {
            last_message_id: ticket.latest_message_id,
          })
          .pipe(
            map(() => ({ ...ticket, unread: false })),
            catchError(() => of(ticket)),
          );
      }),
    );
  }

  listRecords(
    query: SupportTicketListQuery = {},
  ): Observable<Paginated<SupportTicket> | undefined> {
    return this.list(supportTicketListParams(this.ownershipScope(query)));
  }

  /**
   * The one write. JSON body, `PUT`, six permitted keys at most.
   *
   * The response is **message-only** — `handleUpdate()` returns
   * `messageResponse(...)` with no `data` (Constraint 1) — so `ApiClient`
   * hands back `undefined` on success. That `undefined` is *not* a failure and
   * must never be read as a ticket: `reviewed_by` and `reviewed_at` are
   * stamped server-side and are invisible until the caller refetches.
   */
  updateTicket(
    id: number,
    payload: SupportTicketUpdatePayload,
    options: FormWriteOptions,
  ): Observable<void> {
    return this.api
      .put<never>(`${this.resourcePath}/${id}`, payload, { context: options.context })
      .pipe(map(() => undefined));
  }

  /**
   * `GET /support-tickets/export` streams the `.xlsx` directly — plan §6.5
   * pattern **B**. There is no `throttle:` middleware on this route, so a 429
   * is not part of this contract and no cooldown UI belongs here.
   *
   * A zero-row result is **`400` JSON inside the blob**, not an empty
   * spreadsheet (Constraint 10); `export-button`'s sync path already sniffs for
   * that and surfaces the server's own localized message instead of saving a
   * file.
   */
  exportFile(query: SupportTicketListQuery = {}): Observable<Blob> {
    return this.downloadSyncExport(supportTicketExportParams(this.ownershipScope(query)));
  }

  private ownershipScope(query: SupportTicketListQuery): SupportTicketListQuery {
    return query.mine === 1
      ? {
          ...query,
          assignedId: this.session.admin()?.id ?? 0,
          assignedType: MORPH_ACTOR_CLASSES.admin,
        }
      : query;
  }

  reply(id: number, content: string, visibility: number, files: readonly File[], version?: number) {
    const body = new FormData();
    body.append('body', content);
    body.append('visibility', String(visibility));
    if (version !== undefined) body.append('version', String(version));
    for (const file of files) body.append('attachments[]', file);
    return this.api.post<unknown>(`support-tickets/${id}/messages`, body);
  }

  transition(id: number, status: number, reason: string, version?: number) {
    return this.api.patch<unknown>(`support-tickets/${id}/status`, {
      status,
      reason: reason || undefined,
      version,
    });
  }

  assign(id: number, assignedId: number | null, assignedType: string, version?: number) {
    return this.api.patch<unknown>(`support-tickets/${id}/assignment`, {
      assigned_id: assignedId,
      assigned_type: assignedId === null ? null : assignedType,
      version,
    });
  }

  changePriority(id: number, priority: number, version?: number) {
    return this.api.patch<unknown>(`support-tickets/${id}`, { priority, version });
  }

  escalate(id: number, reason: string, version?: number) {
    return this.api.post<unknown>(`support-tickets/${id}/escalate`, { reason, version });
  }

  downloadAttachment(id: number, attachmentId: number) {
    return this.api.getBlob(`support-tickets/${id}/attachments/${attachmentId}`);
  }

  downloadLegacyImage(id: number) {
    return this.api.getBlob(`support-tickets/${id}/image`);
  }

  routeToTenant(id: number, tenantId: number, reason: string, version?: number) {
    return this.api.post<unknown>(`support-tickets/${id}/route-to/${tenantId}`, {
      reason,
      version,
    });
  }
}
import { MORPH_ACTOR_CLASSES } from '@shared/utils/morph-actor';
