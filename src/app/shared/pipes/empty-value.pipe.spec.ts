import { EmptyValuePipe } from './empty-value.pipe';

describe('EmptyValuePipe', () => {
  const pipe = new EmptyValuePipe();

  it('renders null, undefined and the empty string as the dash', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform(undefined)).toBe('—');
    expect(pipe.transform('')).toBe('—');
  });

  it('renders real values — including 0 and "0" — as themselves', () => {
    expect(pipe.transform(0)).toBe('0');
    expect(pipe.transform('0')).toBe('0');
    expect(pipe.transform('Acme')).toBe('Acme');
    expect(pipe.transform(42)).toBe('42');
  });

  it('accepts a custom fallback for screens with a richer "not set" string', () => {
    expect(pipe.transform(null, 'not registered')).toBe('not registered');
    expect(pipe.transform('', 'not registered')).toBe('not registered');
  });
});
