import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Country, State } from '@domain/models/geo.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GeoLookupService } from '../../services/geo-lookup.service';
import { GeoResourceService } from '../../services/geo-resource.service';
import { GeoFormComponent } from './geo-form.component';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';

/**
 * One form serves all three levels. What is worth pinning is the part that
 * differs per level (which fields exist and which are required), plus the two
 * contract behaviours that are easy to get wrong: a `PUT` is a full
 * replacement, and 422s arrive with dotted per-locale keys that must land on
 * the translatable group rather than nowhere.
 */
describe('GeoFormComponent', () => {
  let fixture: ComponentFixture<GeoFormComponent>;
  let component: GeoFormComponent;
  let geoApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let lookup: {
    countryOption: ReturnType<typeof vi.fn>;
    stateOption: ReturnType<typeof vi.fn>;
    countries: ReturnType<typeof vi.fn>;
    states: ReturnType<typeof vi.fn>;
    cities: ReturnType<typeof vi.fn>;
    invalidate: ReturnType<typeof vi.fn>;
  };
  let currencyLookup: { activeCurrencies: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function setup(level: 'country' | 'state' | 'city', id?: number): void {
    TestBed.resetTestingModule();
    paramMap$ = new BehaviorSubject(convertToParamMap(id ? { id: String(id) } : {}));

    geoApi = {
      show: vi.fn(() => of(countryRecord)),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };
    lookup = {
      countryOption: vi.fn((id: number) => of({ id, name: 'Egypt' })),
      stateOption: vi.fn((id: number) => of({ id, name: 'Cairo' })),
      countries: vi.fn(() => of(emptyPage())),
      states: vi.fn(() => of(emptyPage())),
      cities: vi.fn(() => of(emptyPage())),
      invalidate: vi.fn(),
    };
    currencyLookup = {
      activeCurrencies: vi.fn(() => of(emptyPage())),
    };
    toast = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [GeoFormComponent],
      providers: [
        provideRouter([{ path: 'geo/countries', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: GeoResourceService, useValue: geoApi },
        { provide: GeoLookupService, useValue: lookup },
        { provide: CurrencyLookupService, useValue: currencyLookup },
        { provide: ToastService, useValue: toast },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            snapshot: { data: { geoLevel: level }, paramMap: paramMap$.value },
          },
        },
      ],
    });
  }

  it('requires a code, dialling code, currency and timezone on a country, and no parent', () => {
    setup('country');
    create();

    expect(component.config.fields.code).toBe('required');
    expect(component.form.controls.code.hasError('required')).toBe(true);
    expect(component.form.controls.phone_code.hasError('required')).toBe(true);
    expect(component.form.controls.currency_id.hasError('required')).toBe(true);
    expect(component.form.controls.timezone.hasError('required')).toBe(true);
    expect(component.form.controls.country_id.hasError('required')).toBe(false);
  });

  it('requires an owning country on a state and leaves the code optional', () => {
    setup('state');
    create();

    expect(component.form.controls.country_id.hasError('required')).toBe(true);
    // The only optional field in the whole feature.
    expect(component.form.controls.code.hasError('required')).toBe(false);
    expect(component.form.controls.phone_code.hasError('required')).toBe(false);
  });

  it('requires both parents on a city, and disables the state until a country is chosen', () => {
    setup('city');
    create();

    expect(component.form.controls.country_id.hasError('required')).toBe(true);
    // The cascade disables the dependent level, so its validators do not run
    // yet — which is the point: a city with no country cannot carry a state.
    expect(component.form.controls.state_id.disabled).toBe(true);
    expect(component.form.invalid).toBe(true);

    component.form.controls.country_id.setValue(12);
    fixture.detectChanges();

    expect(component.form.controls.state_id.enabled).toBe(true);
    expect(component.form.controls.state_id.hasError('required')).toBe(true);
    expect(component.config.fields.code).toBe('none');
  });

  it('always requires a picked location', () => {
    setup('country');
    create();

    expect(component.form.controls.location.hasError('required')).toBe(true);
  });

  it('seeds an existing record from the detail payload, including both locales', () => {
    setup('country', 12);
    create();

    expect(geoApi.show).toHaveBeenCalledWith('country', 12);
    expect(component.form.controls.en.controls.name.value).toBe('Saudi Arabia');
    expect(component.form.controls.ar.controls.name.value).toBe('المملكة العربية السعودية');
    expect(component.form.controls.code.value).toBe('SA');
    // Decimal strings off the wire become the numeric pair the map holds.
    expect(component.form.controls.location.value).toEqual({
      latitude: 23.8859,
      longitude: 45.0792,
    });
    expect(component.form.pristine).toBe(true);
  });

  it('seeds a state without clearing its owning country', () => {
    setup('state', 34);
    geoApi.show.mockReturnValue(of(stateRecord));
    create();

    expect(component.form.controls.country_id.value).toBe(12);
  });

  it('renders a not-found state rather than an error when the record is gone', () => {
    setup('country', 99);
    geoApi.show.mockReturnValue(throwError(() => notFound()));
    create();

    expect(component.status()).toBe('not-found');
  });

  it('sends every required field on update, because PUT is a full replacement', () => {
    setup('country', 12);
    create();
    component.submit();

    expect(geoApi.update).toHaveBeenCalledTimes(1);
    const payload = geoApi.update.mock.calls[0]?.[2] as Record<string, unknown>;
    // No rule in the module is `sometimes`, so an omitted field is a 422.
    expect(Object.keys(payload).sort()).toEqual(
      [
        'ar',
        'code',
        'currency_id',
        'en',
        'is_active',
        'latitude',
        'longitude',
        'phone_code',
        'timezone',
      ].sort(),
    );
    expect(payload['currency_id']).toBe(3);
    expect(payload['timezone']).toBe('Asia/Riyadh');
    expect(typeof payload['latitude']).toBe('string');
  });

  it('maps a per-locale 422 onto the translatable control', () => {
    setup('country');
    create();
    fillValidCountry();

    geoApi.create.mockReturnValue(
      throwError(
        () =>
          ({
            statusCode: 422,
            message: 'validation',
            errors: { 'ar.name': ['The ar.name field is required.'], code: ['Taken.'] },
          }) satisfies ApiError,
      ),
    );

    component.submit();

    // Dotted locale keys must reach the group's own control, or the operator
    // sees a summary with no field highlighted.
    expect(component.form.get('ar.name')?.errors?.['api']).toBeTruthy();
    expect(component.form.controls.code.errors?.['api']).toBeTruthy();
  });

  it('drops the cached pickers for this level and below after a successful write', () => {
    setup('country');
    create();
    fillValidCountry();

    component.submit();

    // A saved country can now appear in — or vanish from — the state and city
    // feeds as well as its own.
    expect(lookup.invalidate).toHaveBeenCalledWith('country');
    expect(toast.success).toHaveBeenCalledWith('geo.country.form.created');
  });

  function create(): void {
    fixture = TestBed.createComponent(GeoFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillValidCountry(): void {
    component.form.setValue({
      en: { name: 'Saudi Arabia' },
      ar: { name: 'المملكة العربية السعودية' },
      code: 'SA',
      phone_code: '+966',
      timezone: 'Asia/Riyadh',
      currency_id: 3,
      country_id: null,
      state_id: null,
      location: { latitude: 23.8859, longitude: 45.0792 },
      is_active: true,
    });
  }
});

const countryRecord: Country = {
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
  updated_at: '2026-08-01T10:00:00+00:00',
  longitude: '45.0792000',
  latitude: '23.8859000',
  translations: {
    en: { name: 'Saudi Arabia' },
    ar: { name: 'المملكة العربية السعودية' },
  },
};

const stateRecord: State = {
  id: 34,
  country_id: 12,
  country_name: 'Saudi Arabia',
  code: '01',
  name: 'Riyadh Province',
  is_active: 1,
  created_at: '2026-08-01T10:00:00+00:00',
  updated_at: '2026-08-01T10:00:00+00:00',
  longitude: '46.6753000',
  latitude: '24.7136000',
  translations: { en: { name: 'Riyadh Province' }, ar: { name: 'منطقة الرياض' } },
};

function notFound(): ApiError {
  return { statusCode: 404, message: 'Country not found' };
}

function emptyPage() {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}
