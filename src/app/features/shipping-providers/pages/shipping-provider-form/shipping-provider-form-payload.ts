import { ShippingProviderPayload } from '@domain/models/shipping-provider.model';

export interface ShippingProviderFormValue {
  code: string;
  name: string;
  status: boolean;
  supports_labels: boolean;
  supports_tracking: boolean;
}

/**
 * `StoreShippingProviderRequest`/`UpdateShippingProviderRequest`: `code` is
 * free-form (no carrier-code enum exists — `manual` is currently the only
 * implementation), so it is trimmed but never transformed in case; `name` is
 * trimmed; the three flags are sent as `0|1`, matching the resource's own
 * `(int)`/`(bool)` casts.
 */
export function toShippingProviderPayload(
  value: ShippingProviderFormValue,
): ShippingProviderPayload {
  return {
    code: value.code.trim(),
    name: value.name.trim(),
    status: value.status ? 1 : 0,
    supports_labels: value.supports_labels ? 1 : 0,
    supports_tracking: value.supports_tracking ? 1 : 0,
  };
}
