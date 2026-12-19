import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { GEO_LEVELS, GeoLevel } from '@domain/models/geo.model';
import { CitiesApiService } from './cities-api.service';
import { CountriesApiService } from './countries-api.service';
import { GeoDropdownQuery } from './geo-api.service';
import { StatesApiService } from './states-api.service';

/** Dependent-record counts shown in a cascade-delete confirmation. */
export interface GeoChildCounts {
  states: number;
  cities: number;
}

/**
 * The one method {@link GeoLookupService.feed} needs from a level's API
 * service. Structural rather than the concrete class so the cache does not have
 * to name three generic parameters it never uses.
 */
interface GeoDropdownSource {
  dropdown(query: GeoDropdownQuery): Observable<Paginated<DropdownOption> | undefined>;
}

@Injectable({ providedIn: 'root' })
export class GeoLookupService {
  private readonly countriesApi = inject(CountriesApiService);
  private readonly statesApi = inject(StatesApiService);
  private readonly citiesApi = inject(CitiesApiService);
  private readonly cache = inject(ReferenceDataCache);

  /** Country options, optionally narrowed by a server-side search. */
  countries(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('country', this.countriesApi, query);
  }

  countryOption(id: number): Observable<DropdownOption | undefined> {
    return this.countriesApi
      .show(id)
      .pipe(map((row) => (row ? { id: row.id, name: row.name } : undefined)));
  }

  stateOption(id: number): Observable<DropdownOption | undefined> {
    return this.statesApi
      .show(id)
      .pipe(map((row) => (row ? { id: row.id, name: row.name } : undefined)));
  }

  cityOption(id: number): Observable<DropdownOption | undefined> {
    return this.citiesApi
      .show(id)
      .pipe(map((row) => (row ? { id: row.id, name: row.name } : undefined)));
  }

  /**
   * State options for one country. Passing no `countryId` returns every state,
   * which is what the states *list* filter wants; the cascading form control
   * always supplies one.
   */
  states(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('state', this.statesApi, query);
  }

  /** City options, narrowed by `stateId` (preferred) or `countryId`. */
  cities(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('city', this.citiesApi, query);
  }

  /**
   * Drops the cached feeds for `level` and everything under it.
   *
   * Called after every geo mutation. A country edit invalidates states and
   * cities too — not out of caution, but because a country delete really does
   * remove them.
   */
  invalidate(level: GeoLevel): void {
    const from = GEO_LEVELS.indexOf(level);
    for (const affected of GEO_LEVELS.slice(from)) {
      this.cache.invalidate('geography', { level: affected });
    }
  }

  /** Drops every cached feed — used when the interface language changes. */
  invalidateAll(): void {
    this.cache.invalidate('geography');
  }

  /**
   * How many states and cities a country owns, or how many cities a state
   * owns, for the cascade-delete confirmation.
   *
   * Best-effort by design: there is no impact-preview endpoint, so these are
   * two ordinary list reads with `per_page=1` whose `pagination.total` is the
   * only thing read. A failure resolves to `null` rather than rejecting, so a
   * transient error degrades the dialog to a cascade warning without numbers
   * instead of blocking a legitimate deletion.
   */
  childCounts(level: 'country' | 'state', id: number): Observable<GeoChildCounts | null> {
    const cities = this.citiesApi
      .listRecords(
        level === 'country' ? { countryId: id, per_page: 1 } : { stateId: id, per_page: 1 },
      )
      .pipe(map(totalOf));

    if (level === 'state') {
      return cities.pipe(
        map((cityCount): GeoChildCounts => ({ states: 0, cities: cityCount })),
        catchError(() => of(null)),
      );
    }

    const states = this.statesApi.listRecords({ countryId: id, per_page: 1 }).pipe(map(totalOf));

    return forkJoin({ states, cities }).pipe(catchError(() => of(null)));
  }

  private feed(
    level: GeoLevel,
    api: GeoDropdownSource,
    query: GeoDropdownQuery,
  ): Observable<Paginated<DropdownOption> | undefined> {
    // A searched feed is a narrowing of a list, not reference data.
    if (query.search) {
      return api.dropdown(query);
    }

    return this.cache.read('geography', { ...query, level }, () => api.dropdown(query));
  }
}

function totalOf(page: Paginated<unknown> | undefined): number {
  return page?.pagination.total ?? 0;
}
