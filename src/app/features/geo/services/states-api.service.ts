import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue } from '@core/api/query-params.util';
import { State, StateListItem, StatePayload } from '@domain/models/geo.model';
import { StateListQuery } from '../models/geo-filters.model';
import { GeoApiService } from './geo-api.service';

/**
 * `/area/states` — verified against `Modules/Area/routes/admin-api.php:31-44`.
 *
 * Filters: `search` (translated name or code), `isActive`, `countryId`.
 * Both index and show eager-load `country`, so `country_name` rides along on
 * every row and the owning-country column costs no extra request.
 */
@Injectable({ providedIn: 'root' })
export class StatesApiService extends GeoApiService<
  State,
  StateListItem,
  StateListQuery,
  StatePayload
> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'area/states');
  }

  protected override filterParams(query: StateListQuery): Record<string, QueryParamValue> {
    return { isActive: query.isActive, countryId: query.countryId };
  }
}
