import { Injectable } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue } from '@core/api/query-params.util';
import { Country, CountryListItem, CountryPayload } from '@domain/models/geo.model';
import { CountryListQuery } from '../models/geo-filters.model';
import { GeoApiService } from './geo-api.service';

/**
 * `/area/countries` — verified against `Modules/Area/routes/admin-api.php:17-29`.
 *
 * Filters: `search` (matches the translated name **or** the code) and
 * `isActive`. There is no `code` filter despite `documentation/modules/area.md`
 * claiming one — `CountryFilter` implements no such method, and an unbacked
 * filter key is silently dropped rather than rejected.
 */
@Injectable({ providedIn: 'root' })
export class CountriesApiService extends GeoApiService<
  Country,
  CountryListItem,
  CountryListQuery,
  CountryPayload
> {
  constructor(api: ApiClient) {
    super(api, 'area/countries');
  }

  protected override filterParams(query: CountryListQuery): Record<string, QueryParamValue> {
    return { isActive: query.isActive };
  }
}
