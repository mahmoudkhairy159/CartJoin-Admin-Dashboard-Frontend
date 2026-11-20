import { formatMoney, withCurrencyCode } from './money-format';

describe('formatMoney', () => {
  it.each([
    ['98765432.10', '98,765,432.10'],
    ['1234.50', '1,234.50'],
    ['999.99', '999.99'],
    ['0.50', '0.50'],
    ['1000', '1,000'],
    ['-12500.00', '-12,500.00'],
  ])('groups %s as %s', (value, expected) => {
    expect(formatMoney(value)).toBe(expected);
  });

  it('keeps every digit of a value beyond floating-point precision', () => {
    expect(formatMoney('123456789012345678.90')).toBe('123,456,789,012,345,678.90');
  });

  it.each(['', '—', '12.50 SAR', 'abc', '1,234.50'])(
    'returns non-decimal input %j unchanged',
    (value) => {
      expect(formatMoney(value)).toBe(value);
    },
  );
});

describe('withCurrencyCode', () => {
  it('appends the payload code with a space', () => {
    expect(withCurrencyCode('499.00', 'EGP')).toBe('499.00 EGP');
  });

  it.each([null, undefined, '   '])('never defaults when the code is %j', (code) => {
    expect(withCurrencyCode('499.00', code)).toBe('499.00');
  });

  it('renders nothing for a missing amount', () => {
    expect(withCurrencyCode(null, 'EGP')).toBe('');
    expect(withCurrencyCode(undefined, 'EGP')).toBe('');
  });
});
