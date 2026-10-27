import {
  ShippingProviderFormValue,
  toShippingProviderPayload,
} from './shipping-provider-form-payload';

describe('toShippingProviderPayload', () => {
  it('trims code and name and sends every flag as 0|1', () => {
    const payload = toShippingProviderPayload(
      formValue({ code: '  manual  ', name: '  Manual carrier  ' }),
    );

    expect(payload.code).toBe('manual');
    expect(payload.name).toBe('Manual carrier');
  });

  it('maps a truthy toggle to 1 and a falsy toggle to 0', () => {
    const active = toShippingProviderPayload(
      formValue({ status: true, supports_labels: true, supports_tracking: false }),
    );
    expect(active.status).toBe(1);
    expect(active.supports_labels).toBe(1);
    expect(active.supports_tracking).toBe(0);

    const inactive = toShippingProviderPayload(
      formValue({ status: false, supports_labels: false, supports_tracking: true }),
    );
    expect(inactive.status).toBe(0);
    expect(inactive.supports_labels).toBe(0);
    expect(inactive.supports_tracking).toBe(1);
  });

  it('never transforms the carrier code beyond trimming — it is free-form, not an enum', () => {
    const payload = toShippingProviderPayload(formValue({ code: 'ARAMEX-eg' }));
    expect(payload.code).toBe('ARAMEX-eg');
  });
});

function formValue(overrides: Partial<ShippingProviderFormValue> = {}): ShippingProviderFormValue {
  return {
    code: 'manual',
    name: 'Manual carrier',
    status: true,
    supports_labels: false,
    supports_tracking: false,
    ...overrides,
  };
}
