import { FormControl } from '@angular/forms';

import { phoneE164Validator } from './phone-e164.validator';

describe('phoneE164Validator', () => {
  const validator = phoneE164Validator();

  it('accepts + followed by 10 to 15 digits', () => {
    expect(validator(new FormControl('+201001001001'))).toBeNull();
  });

  it('rejects other shapes', () => {
    // Dashes/spaces never pass the digit-only pattern; plain 10-14 digit
    // local numbers (e.g. Egyptian mobile) are accepted since the
    // phone-first accounts change.
    expect(validator(new FormControl('01-0010-01001'))).toEqual({ e164: true });
  });
});
