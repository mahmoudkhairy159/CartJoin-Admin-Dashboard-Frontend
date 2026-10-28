import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Invoice, InvoiceSequenceIntegrityRow } from '@domain/models/invoice.model';
import { InvoiceListQuery } from '../models/invoice-filters.model';
import { invoiceListParams } from './invoice-query.util';

/**
 * `Modules/Invoice/routes/admin-api.php` — exactly three routes, all GET:
 *
 * ```php
 * Route::get('invoices',                       [InvoiceController::class, 'index']);
 * Route::get('invoices/{invoice}',             [InvoiceController::class, 'show'])->whereNumber('invoice');
 * Route::get('invoice-sequences/integrity',    [InvoiceSequenceController::class, 'integrity']);
 * ```
 *
 * Cross-tenant, read-only oversight. There is **no** create, update, destroy,
 * cancel, PDF, export, credit-note, settings or `list-dropdown` route on this
 * guard — issuance and cancellation are tenant-guard operations — so the
 * inherited `CrudApiService` mutators must never be called from this feature.
 * Only `show()` and `listRecords()` correspond to a real endpoint.
 */
@Injectable({ providedIn: 'root' })
export class InvoicesApiService extends CrudApiService<Invoice, number, Invoice> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'invoices');
  }

  listRecords(query: InvoiceListQuery = {}): Observable<Paginated<Invoice> | undefined> {
    return this.list(invoiceListParams(query));
  }

  /**
   * `GET /invoice-sequences/integrity` — a sibling path, not a sub-resource of
   * `invoices`, so it bypasses `resourcePath` and calls the client directly.
   *
   * Two irregularities, both verified in `InvoiceSequenceController`:
   *
   * 1. The tenant narrowing param is **`tenant_id` (snake_case)** —
   *    `$request->query('tenant_id')` — not the `tenantId` every list filter
   *    uses, because it is read off the request rather than through
   *    `EloquentFilter`.
   * 2. The response is a **bare array**, not a resource and not a paginated
   *    envelope: `successResponse($this->numberGenerator->integrityReport())`.
   *    `ApiClient.normalizeData` passes a non-paginated `data` through
   *    untouched, so the array arrives as-is and must not be paged.
   */
  sequenceIntegrity(tenantId?: number): Observable<InvoiceSequenceIntegrityRow[] | undefined> {
    return this.api.get<InvoiceSequenceIntegrityRow[]>('invoice-sequences/integrity', {
      params: toQueryParams({ tenant_id: tenantId }),
    });
  }
}
