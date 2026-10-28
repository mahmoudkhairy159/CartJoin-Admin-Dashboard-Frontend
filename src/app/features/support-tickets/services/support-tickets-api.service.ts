import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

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

  listRecords(
    query: SupportTicketListQuery = {},
  ): Observable<Paginated<SupportTicket> | undefined> {
    return this.list(supportTicketListParams(query));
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
    return this.downloadSyncExport(supportTicketExportParams(query));
  }
}
