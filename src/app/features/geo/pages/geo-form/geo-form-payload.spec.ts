import { GeoFormValue, toGeoPayload } from './geo-form-payload';

/**
 * The mapper is where the two contract details that bite hardest live:
 * coordinates must leave as **strings** (a JSON number is rejected with "must
 * be a string"), and each level must emit only the keys it actually accepts.
 */
describe('toGeoPayload', () => {
  it('sends coordinates as strings, never numbers', () => {
    const payload = toGeoPayload('country', formValue());

    expect(payload.latitude).toBe('24.7136');
    expect(payload.longitude).toBe('46.6753');
    expect(typeof payload.latitude).toBe('string');
  });

  it('sends is_active as the 0|1 tinyint the platform requires', () => {
    expect(toGeoPayload('country', formValue({ is_active: true })).is_active).toBe(1);
    expect(toGeoPayload('country', formValue({ is_active: false })).is_active).toBe(0);
  });

  it('emits code, phone_code, timezone and currency_id for a country and no parent ids', () => {
    const payload = toGeoPayload('country', formValue()) as unknown as Record<string, unknown>;

    expect(payload['code']).toBe('SA');
    expect(payload['phone_code']).toBe('+966');
    expect(payload['timezone']).toBe('Asia/Riyadh');
    expect(payload['currency_id']).toBe(3);
    expect(payload['country_id']).toBeUndefined();
    expect(payload['state_id']).toBeUndefined();
  });

  it('trims the country timezone', () => {
    const payload = toGeoPayload(
      'country',
      formValue({ timezone: '  Asia/Riyadh  ' }),
    ) as unknown as Record<string, unknown>;

    expect(payload['timezone']).toBe('Asia/Riyadh');
  });

  it('emits the owning country and a nullable code for a state', () => {
    const payload = toGeoPayload('state', formValue({ code: '  ' })) as unknown as Record<
      string,
      unknown
    >;

    expect(payload['country_id']).toBe(12);
    // An empty box means "no code", not an empty string: the rule is
    // `nullable`, and `''` would be persisted as an empty code.
    expect(payload['code']).toBeNull();
    expect(payload['phone_code']).toBeUndefined();
    expect(payload['state_id']).toBeUndefined();
  });

  it('emits both parents for a city and no code', () => {
    const payload = toGeoPayload('city', formValue()) as unknown as Record<string, unknown>;

    expect(payload['country_id']).toBe(12);
    expect(payload['state_id']).toBe(34);
    expect(payload['code']).toBeUndefined();
    expect(payload['phone_code']).toBeUndefined();
  });

  it('trims the translated names', () => {
    const payload = toGeoPayload('city', formValue({ en: { name: '  Riyadh  ' } }));

    expect(payload.en.name).toBe('Riyadh');
  });

  it('degrades a missing coordinate to an empty string rather than throwing', () => {
    // The control is `required`, so the form stops an empty submit long before
    // this; throwing here would turn a validation problem into a crash.
    const payload = toGeoPayload('country', formValue({ location: null }));

    expect(payload.latitude).toBe('');
    expect(payload.longitude).toBe('');
  });
});

function formValue(overrides: Partial<GeoFormValue> = {}): GeoFormValue {
  return {
    en: { name: 'Riyadh' },
    ar: { name: 'الرياض' },
    code: 'SA',
    phone_code: '+966',
    timezone: 'Asia/Riyadh',
    currency_id: 3,
    country_id: 12,
    state_id: 34,
    location: { latitude: 24.7136, longitude: 46.6753 },
    is_active: true,
    ...overrides,
  };
}
