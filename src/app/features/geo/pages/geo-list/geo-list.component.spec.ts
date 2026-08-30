import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { Pagination } from '@core/models/paginated.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { CityListItem, CountryListItem } from '@domain/models/geo.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GeoLookupService } from '../../services/geo-lookup.service';
import { GeoResourceService } from '../../services/geo-resource.service';
import { GeoListComponent } from './geo-list.component';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';

/**
 * One component serves all three levels, so the level-parameterised behaviour
 * is what these assert: that the route's `geoLevel` picks the right columns,
 * filters, permissions and i18n namespace, and that the shared list machinery
 * (paging, filtering, empty states, gating) behaves identically underneath.
 */
describe('GeoListComponent', () => {
  let fixture: ComponentFixture<GeoListComponent>;
  let geoApi: {
    list: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    exportFile: ReturnType<typeof vi.fn>;
    mutationsFor: (level: string) => { destroy: unknown; toggleActive: unknown };
  };
  let lookup: {
    countries: ReturnType<typeof vi.fn>;
    states: ReturnType<typeof vi.fn>;
    cities: ReturnType<typeof vi.fn>;
    invalidate: ReturnType<typeof vi.fn>;
    childCounts: ReturnType<typeof vi.fn>;
  };
  let currencyLookup: { activeCurrencies: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function setup(level: 'country' | 'state' | 'city', permissions: PermissionKey[]): void {
    TestBed.resetTestingModule();
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));

    geoApi = {
      list: vi.fn(() => of(page([]))),
      destroy: vi.fn(() => of(undefined)),
      toggleActive: vi.fn(() => of(undefined)),
      exportFile: vi.fn(() => new Subject()),
      mutationsFor: () => ({
        destroy: geoApi.destroy,
        toggleActive: geoApi.toggleActive,
      }),
    };
    lookup = {
      countries: vi.fn(() => of({ items: [], pagination: pagination(0) })),
      states: vi.fn(() => of({ items: [], pagination: pagination(0) })),
      cities: vi.fn(() => of({ items: [], pagination: pagination(0) })),
      invalidate: vi.fn(),
      childCounts: vi.fn(() => of({ states: 2, cities: 9 })),
    };
    currencyLookup = {
      activeCurrencies: vi.fn(() => of({ items: [], pagination: pagination(0) })),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    TestBed.configureTestingModule({
      imports: [GeoListComponent],
      providers: [
        provideRouter([{ path: 'geo/countries', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: GeoResourceService, useValue: geoApi },
        { provide: GeoLookupService, useValue: lookup },
        { provide: CurrencyLookupService, useValue: currencyLookup },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { data: { geoLevel: level }, queryParamMap: queryParamMap$.value },
          },
        },
      ],
    });

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(permissions));
  }

  it('renders loading while the first page is in flight', () => {
    setup('country', ALL_COUNTRY_PERMISSIONS);
    geoApi.list.mockReturnValueOnce(new Subject());
    create();

    expect(text()).toContain('geo.country.list.loading');
  });

  it('renders the level-specific empty state with a create affordance', () => {
    setup('city', ALL_CITY_PERMISSIONS);
    create();

    expect(text()).toContain('geo.city.list.empty.title');
    expect(text()).toContain('geo.city.actions.create');
  });

  it('renders the country columns for the country level', () => {
    setup('country', ALL_COUNTRY_PERMISSIONS);
    geoApi.list.mockReturnValueOnce(of(page([countryRow])));
    create();

    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).toEqual([
      'id',
      'code',
      'name',
      'timezone',
      'currency',
      'phone_code',
      'is_active',
      'actions',
    ]);
  });

  it('renders both parent columns for the city level', () => {
    setup('city', ALL_CITY_PERMISSIONS);
    geoApi.list.mockReturnValueOnce(of(page([cityRow])));
    create();

    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).toContain('country_name');
    expect(keys).toContain('state_name');
    expect(text()).toContain('Saudi Arabia');
    expect(text()).toContain('Riyadh Province');
  });

  it('offers status and currency filters on countries', () => {
    setup('country', ALL_COUNTRY_PERMISSIONS);
    create();

    // No `code` filter: `CountryFilter` implements none, and an unbacked key
    // is silently dropped rather than rejected.
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['isActive', 'currencyId']);
  });

  it('offers both parent filters on cities', () => {
    setup('city', ALL_CITY_PERMISSIONS);
    create();

    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['isActive', 'countryId', 'stateId']);
  });

  it('hides every write affordance from a view-only operator', () => {
    setup('country', ['countries.show']);
    geoApi.list.mockReturnValueOnce(of(page([countryRow])));
    create();

    expect(querySelector('[data-testid="create-country"]')).toBeNull();
    expect(querySelector('[data-testid="export-start"]')).toBeNull();
    expect(querySelector('[data-testid="geo-edit-12"]')).toBeNull();
    expect(querySelector('[data-testid="geo-delete-12"]')).toBeNull();
  });

  it('shows the export control only with the level export permission', () => {
    setup('country', ['countries.show', 'countries.export']);
    geoApi.list.mockReturnValueOnce(of(page([countryRow])));
    create();

    expect(querySelector('[data-testid="export-start"]')).not.toBeNull();
  });

  it('reloads after a status flip rather than assuming the new value', () => {
    setup('country', ALL_COUNTRY_PERMISSIONS);
    geoApi.list.mockReturnValue(of(page([countryRow])));
    create();

    fixture.componentInstance.toggleActive(countryRow);

    expect(geoApi.toggleActive).toHaveBeenCalledWith(12);
    // The response is message-only and carries no status, so the row is
    // refetched — never flipped optimistically.
    expect(geoApi.list).toHaveBeenCalledTimes(2);
  });

  it('names the cascade and its child counts before deleting a country', () => {
    setup('country', ALL_COUNTRY_PERMISSIONS);
    geoApi.list.mockReturnValue(of(page([countryRow])));
    create();

    fixture.componentInstance.confirmDelete(countryRow);

    expect(lookup.childCounts).toHaveBeenCalledWith('country', 12);
    const data = dialog.open.mock.calls[0]?.[1]?.data as {
      body: string;
      bodyParams: Record<string, unknown>;
    };
    // Deleting a country cascades in the database with a message-only 200 and
    // no warning from the API; the dialog is the only place an operator can
    // learn that.
    expect(data.body).toBe('geo.country.delete.promptWithCounts');
    expect(data.bodyParams).toMatchObject({ name: 'Saudi Arabia', states: 2, cities: 9 });
  });

  it('falls back to the cascade warning without numbers when the counts fail', () => {
    setup('country', ALL_COUNTRY_PERMISSIONS);
    lookup.childCounts.mockReturnValueOnce(of(null));
    geoApi.list.mockReturnValue(of(page([countryRow])));
    create();

    fixture.componentInstance.confirmDelete(countryRow);

    const data = dialog.open.mock.calls[0]?.[1]?.data as { body: string };
    // A transient count failure must not block a legitimate deletion.
    expect(data.body).toBe('geo.country.delete.promptCascade');
  });

  it('skips the count lookup entirely for a city, which cascades to nothing', () => {
    setup('city', ALL_CITY_PERMISSIONS);
    geoApi.list.mockReturnValue(of(page([cityRow])));
    create();

    fixture.componentInstance.confirmDelete(cityRow);

    expect(lookup.childCounts).not.toHaveBeenCalled();
  });

  it('forces countryId on the list request when scoped under a country', () => {
    setup('state', ALL_STATE_PERMISSIONS);
    create({ scopedCountryId: 250 });

    expect(geoApi.list).toHaveBeenCalledWith(
      'state',
      expect.objectContaining({ countryId: 250 }),
    );
    expect(fixture.componentInstance.columns().map((column) => column.key)).not.toContain(
      'country_name',
    );
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'isActive',
    ]);
  });

  it('honours an embedded level override instead of the route geoLevel', () => {
    setup('country', ALL_CITY_PERMISSIONS);
    create({ level: 'city', scopedCountryId: 12 });

    expect(fixture.componentInstance.config.level).toBe('city');
    expect(geoApi.list).toHaveBeenCalledWith(
      'city',
      expect.objectContaining({ countryId: 12 }),
    );
  });

  function create(inputs?: {
    level?: 'country' | 'state' | 'city';
    scopedCountryId?: number;
    scopedStateId?: number;
  }): void {
    fixture = TestBed.createComponent(GeoListComponent);
    if (inputs?.level) {
      fixture.componentRef.setInput('level', inputs.level);
    }
    if (inputs?.scopedCountryId !== undefined) {
      fixture.componentRef.setInput('scopedCountryId', inputs.scopedCountryId);
    }
    if (inputs?.scopedStateId !== undefined) {
      fixture.componentRef.setInput('scopedStateId', inputs.scopedStateId);
    }
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function querySelector(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});

const ALL_COUNTRY_PERMISSIONS: PermissionKey[] = [
  'countries.show',
  'countries.create',
  'countries.update',
  'countries.destroy',
  'countries.export',
];

const ALL_STATE_PERMISSIONS: PermissionKey[] = [
  'states.show',
  'states.create',
  'states.update',
  'states.destroy',
  'states.export',
];

const ALL_CITY_PERMISSIONS: PermissionKey[] = [
  'cities.show',
  'cities.create',
  'cities.update',
  'cities.destroy',
  'cities.export',
];

const countryRow: CountryListItem = {
  id: 12,
  currencyId: null,
  code: 'SA',
  phone_code: '+966',
  timezone: 'Asia/Riyadh',
  name: 'Saudi Arabia',
  currency: null,
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  translations: { en: { name: 'Saudi Arabia' }, ar: { name: 'السعودية' } },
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

function pagination(total: number): Pagination {
  return {
    total,
    per_page: 10,
    current_page: 1,
    last_page: 1,
    from: total ? 1 : null,
    to: total || null,
  };
}

function page<T>(items: T[]) {
  return { items, pagination: pagination(items.length) };
}

function adminWithPermissions(permissions: PermissionKey[]): Administrator {
  return {
    id: 1,
    name: 'Operator',
    email: 'operator@example.test',
    role: {
      id: 1,
      permission_type: RolePermissionType.CUSTOM,
      permissions,
    },
  } as unknown as Administrator;
}
