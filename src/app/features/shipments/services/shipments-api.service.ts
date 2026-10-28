import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { Shipment } from '@domain/models/shipment.model';
import { ShipmentListQuery } from '../models/shipment-filters.model';
import { shipmentListParams } from './shipment-query.util';

/**
 * `Modules/Shipping/routes/admin-api.php` — exactly two routes, both GET,
 * both behind `permission:shipments.show`:
 *
 * ```php
 * Route::get('shipments',            'index');
 * Route::get('shipments/{shipment}', 'show') ->whereNumber('shipment');
 * ```
 *
 * Cross-tenant, read-only oversight. Create/update/append-event live on the
 * tenant/vendor guards, so the inherited `CrudApiService` mutators must never
 * be called from this feature — only `show()` and `listRecords()`
 * correspond to a real endpoint.
 */
@Injectable({ providedIn: 'root' })
export class ShipmentsApiService extends CrudApiService<Shipment, number, Shipment> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'shipments');
  }

  listRecords(query: ShipmentListQuery = {}): Observable<Paginated<Shipment> | undefined> {
    return this.list(shipmentListParams(query));
  }
}
