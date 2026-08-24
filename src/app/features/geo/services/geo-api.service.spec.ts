import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { CityListItem, CountryListItem, StateListItem } from '@domain/models/geo.model';
import { apiUrl } from '../../../../testing/api-url';
import { CitiesApiService } from './cities-api.service';
import { CountriesApiService } from './countries-api.service';
import { StatesApiService } from './states-api.service';

/**
 * Every path and verb below is asserted against
 * `Modules/Area/routes/admin-api.php:14-61`.
 *
 * The highest-risk rows, and why each is pinned:
 *
 * - the toggle is **PATCH** `…/toggle-is-active` (not the PUT that Tenants and
 *   Vendors use, and not the POST that Admins use);
 * - the export is a **GET blob**, not a queued job;
 * - `list-dropdown` always carries an explicit `per_page`, because the
 *   platform's default is ten arbitrary rows;
 * - only each level's own whitelisted filters ever reach the wire, since
 *   `eloquentfilter` silently drops the rest and a discarded filter returns the
 *   *unfiltered* collection;
 * - `sortBy` is emitted only for the three columns the platform honours.
 */
describe('geo API services', () => {
  let countries: CountriesApiService;
  let states: StatesApiService;
  let cities: CitiesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    countries = TestBed.inject(CountriesApiService);
    states = TestBed.inject(StatesApiService);
    cities = TestBed.inject(CitiesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('countries', () => {
    it('lists with the route-file path and only the whitelisted country filters', () => {
      let result: Paginated<CountryListItem> | undefined;

      countries
        .listRecords({ page: 2, per_page: 25, search: 'saudi', isActive: 1, currencyId: 3 })
        .subscribe((value) => {
          result = value;
        });

      const request = http.expectOne(
        apiUrl('/area/countries?page=2&per_page=25&search=saudi&isActive=1&currencyId=3'),
      );
      expect(request.request.method).toBe('GET');
      request.flush(pageEnvelope([rawCountryRow]));

      expect(result?.items[0]).toEqual(countryRow);
    });

    it('never sends a country filter the platform does not implement', () => {
      // `documentation/modules/area.md` advertises a `code` filter on this
      // index. `CountryFilter` implements no such method, so the key would be
      // silently dropped and the response would be the unfiltered collection —
      // a control that looks like it works and does nothing.
      const hostile = { page: 1, code: 'SA', countryId: 4, stateId: 9 } as never;

      countries.listRecords(hostile).subscribe();

      const request = http.expectOne((candidate) =>
        candidate.url === apiUrl('/area/countries'),
      );
      expect(request.request.params.has('code')).toBe(false);
      expect(request.request.params.has('countryId')).toBe(false);
      expect(request.request.params.has('stateId')).toBe(false);
      request.flush(pageEnvelope([]));
    });

    it('maps nullable backend currency_id to the frontend currencyId field', () => {
      let result: Paginated<CountryListItem> | undefined;

      countries.listRecords().subscribe((value) => {
        result = value;
      });

      http.expectOne(apiUrl('/area/countries')).flush(
        pageEnvelope([
          {
            ...rawCountryRow,
            currency_id: null,
            currency: null,
          },
        ]),
      );

      expect(result?.items[0]?.currencyId).toBeNull();
      expect(result?.items[0]?.currency).toBeNull();
    });

    it('emits sortBy only for a column the platform honours', () => {
      countries.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
      const honoured = http.expectOne(
        apiUrl('/area/countries?sortBy=created_at&sortDirection=asc'),
      );
      honoured.flush(pageEnvelope([]));

      // No Area controller overrides `indexSortableColumns()`, so anything
      // outside id/created_at/updated_at falls back to `created_at desc`
      // server-side. Sending it would make the URL claim a sort the list does
      // not have.
      countries.listRecords({ sort: { field: 'name', direction: 'asc' } }).subscribe();
      const dropped = http.expectOne(apiUrl('/area/countries'));
      expect(dropped.request.params.has('sortBy')).toBe(false);
      dropped.flush(pageEnvelope([]));
    });

    it('always sends an explicit dropdown page size and never pins isActive', () => {
      countries.dropdown().subscribe();

      const request = http.expectOne(apiUrl('/area/countries/list-dropdown?per_page=100'));
      expect(request.request.method).toBe('GET');
      // Inactive rows must stay visible: this surface manages them, and hiding
      // them makes a record whose parent was deactivated un-editable.
      expect(request.request.params.has('isActive')).toBe(false);
      request.flush(pageEnvelope([{ id: 1, name: 'Saudi Arabia' }]));
    });

    it('creates, updates, deletes and toggles on the route-file verbs', () => {
      countries.createRecord(countryPayload).subscribe();
      const create = http.expectOne(apiUrl('/area/countries'));
      expect(create.request.method).toBe('POST');
      expect(create.request.body).toEqual(countryPayload);
      create.flush({ success: true, statusCode: 201, message: 'created' });

      countries.updateRecord(12, countryPayload).subscribe();
      const update = http.expectOne(apiUrl('/area/countries/12'));
      expect(update.request.method).toBe('PUT');
      update.flush({ success: true, statusCode: 200, message: 'updated' });

      countries.destroy(12).subscribe();
      const destroy = http.expectOne(apiUrl('/area/countries/12'));
      expect(destroy.request.method).toBe('DELETE');
      destroy.flush({ success: true, statusCode: 200, message: 'deleted' });

      countries.toggleActive(12).subscribe();
      const toggle = http.expectOne(apiUrl('/area/countries/12/toggle-is-active'));
      // PATCH — not the PUT Tenants/Vendors use, nor the POST Admins use.
      expect(toggle.request.method).toBe('PATCH');
      toggle.flush({ success: true, statusCode: 200, message: 'toggled' });
    });

    it('exports synchronously as a blob, carrying the filters but not the paging', () => {
      let blob: Blob | undefined;
      countries
        .exportFile({ page: 3, per_page: 50, search: 'sa', isActive: 0, currencyId: 3 })
        .subscribe((value) => {
          blob = value;
        });

      const request = http.expectOne(
        apiUrl('/area/countries/export?search=sa&isActive=0&currencyId=3'),
      );
      expect(request.request.method).toBe('GET');
      expect(request.request.responseType).toBe('blob');
      // Exporting "page 3" is never what the operator meant.
      expect(request.request.params.has('page')).toBe(false);
      expect(request.request.params.has('per_page')).toBe(false);
      request.flush(new Blob(['x']));

      expect(blob).toBeInstanceOf(Blob);
    });
  });

  describe('states', () => {
    it('lists with the country filter and reads country_name off the row', () => {
      let result: Paginated<StateListItem> | undefined;

      states.listRecords({ countryId: 12, isActive: 1, search: 'riyadh' }).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(
        apiUrl('/area/states?search=riyadh&isActive=1&countryId=12'),
      );
      expect(request.request.method).toBe('GET');
      request.flush(pageEnvelope([stateRow]));

      // Eager-loaded on both index and show, so the owning-country column
      // costs no second request.
      expect(result?.items[0]?.country_name).toBe('Saudi Arabia');
    });

    it('scopes the dropdown to a country', () => {
      states.dropdown({ countryId: 12, per_page: 300 }).subscribe();

      const request = http.expectOne(
        apiUrl('/area/states/list-dropdown?per_page=300&countryId=12'),
      );
      expect(request.request.method).toBe('GET');
      request.flush(pageEnvelope([{ id: 34, name: 'Riyadh Province' }]));
    });

    it('never sends the city-only filter', () => {
      states.listRecords({ stateId: 9 } as never).subscribe();

      const request = http.expectOne(apiUrl('/area/states'));
      expect(request.request.params.has('stateId')).toBe(false);
      request.flush(pageEnvelope([]));
    });
  });

  describe('cities', () => {
    it('lists with both parent filters and reads both parent names', () => {
      let result: Paginated<CityListItem> | undefined;

      cities.listRecords({ countryId: 12, stateId: 34 }).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(apiUrl('/area/cities?countryId=12&stateId=34'));
      request.flush(pageEnvelope([cityRow]));

      expect(result?.items[0]?.country_name).toBe('Saudi Arabia');
      expect(result?.items[0]?.state_name).toBe('Riyadh Province');
    });

    it('keeps coordinates as strings end to end', () => {
      let result: Paginated<CityListItem> | undefined;
      cities.listRecords().subscribe((value) => {
        result = value;
      });
      http.expectOne(apiUrl('/area/cities')).flush(pageEnvelope([cityRow]));

      // `DECIMAL(10,7)`: the platform echoes its own precision and validates
      // the field as a string on write. Parsing it here would round-trip a
      // different value back.
      expect(result?.items[0]?.latitude).toBe('24.7136000');
      expect(typeof result?.items[0]?.longitude).toBe('string');
    });

    it('scopes the dropdown to a state', () => {
      cities.dropdown({ stateId: 34 }).subscribe();

      const request = http.expectOne(
        apiUrl('/area/cities/list-dropdown?per_page=100&stateId=34'),
      );
      request.flush(pageEnvelope([{ id: 77, name: 'Riyadh' }]));
    });

    it('toggles with PATCH on the /area/cities path', () => {
      cities.toggleActive(77).subscribe();

      const request = http.expectOne(apiUrl('/area/cities/77/toggle-is-active'));
      expect(request.request.method).toBe('PATCH');
      request.flush({ success: true, statusCode: 200, message: 'toggled' });
    });
  });

  it('never addresses an async export route on any level', () => {
    // C4: this module streams the file. There is no `POST /export`, no
    // `/export/{job}/status` and no `/export/{job}/download` to call.
    countries.exportFile().subscribe();
    http.expectOne((request) => request.url === apiUrl('/area/countries/export')).flush(new Blob());

    http.verify();
  });
});

const countryRow: CountryListItem = {
  id: 12,
  currencyId: 3,
  code: 'SA',
  phone_code: '+966',
  timezone: 'Asia/Riyadh',
  name: 'Saudi Arabia',
  currency: {
    id: 3,
    name: 'Saudi Riyal',
    code: 'SAR',
    symbol: 'ر.س',
    exchange_rate: '1.000000',
    is_active: 1,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
  },
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  translations: { en: { name: 'Saudi Arabia' }, ar: { name: 'المملكة العربية السعودية' } },
};

const { currencyId: rawCountryCurrencyId, ...rawCountryBase } = countryRow;
const rawCountryRow = {
  ...rawCountryBase,
  currency_id: rawCountryCurrencyId,
};

const stateRow: StateListItem = {
  id: 34,
  country_id: 12,
  country_name: 'Saudi Arabia',
  code: '01',
  name: 'Riyadh Province',
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  translations: { en: { name: 'Riyadh Province' }, ar: { name: 'منطقة الرياض' } },
};

const cityRow: CityListItem = {
  id: 77,
  country_id: 12,
  state_id: 34,
  country_name: 'Saudi Arabia',
  state_name: 'Riyadh Province',
  longitude: '46.6753000',
  latitude: '24.7136000',
  name: 'Riyadh',
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  translations: { en: { name: 'Riyadh' }, ar: { name: 'الرياض' } },
};

const countryPayload = {
  en: { name: 'Saudi Arabia' },
  ar: { name: 'المملكة العربية السعودية' },
  code: 'SA',
  phone_code: '+966',
  timezone: 'Asia/Riyadh',
  currency_id: 3,
  longitude: '45.0792',
  latitude: '23.8859',
  is_active: 1 as const,
};

function pageEnvelope<T>(items: readonly T[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 10,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}
