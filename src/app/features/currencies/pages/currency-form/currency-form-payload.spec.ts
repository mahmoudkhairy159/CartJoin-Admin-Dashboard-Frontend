import { CurrencyFormValue, toCurrencyPayload } from './currency-form-payload';

describe('toCurrencyPayload', () => {
  it('uppercases the ISO code and sends the active flag as 0|1', () => {
    const payload = toCurrencyPayload(formValue({ code: 'usd', is_active: false }));

    expect(payload.code).toBe('USD');
    expect(payload.is_active).toBe(0);
  });

  it('keeps exchange_rate as a string and never coerces it to a number', () => {
    const payload = toCurrencyPayload(formValue({ exchange_rate: '1.230000' }));

    expect(payload.exchange_rate).toBe('1.230000');
    expect(typeof payload.exchange_rate).toBe('string');
  });

  it('trims translated names and turns blank optional fields into null', () => {
    const payload = toCurrencyPayload(
      formValue({
        en: { name: '  US Dollar  ' },
        symbol: '   ',
        exchange_rate: '',
      }),
    );

    expect(payload.en.name).toBe('US Dollar');
    expect(payload.symbol).toBeNull();
    expect(payload.exchange_rate).toBeNull();
  });
});

function formValue(overrides: Partial<CurrencyFormValue> = {}): CurrencyFormValue {
  return {
    en: { name: 'US Dollar' },
    ar: { name: 'دولار أمريكي' },
    code: 'USD',
    symbol: '$',
    exchange_rate: '1.000000',
    is_active: true,
    ...overrides,
  };
}

