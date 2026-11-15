import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/** Status tones express positive, negative, attention or neutral meaning. */
export function vendorAddressTypeVariant(
  type: VendorAddressType | null | undefined,
): StatusChipVariant {
  switch (type) {
    case VendorAddressType.LEGAL:
      return 'neutral';
    case VendorAddressType.WAREHOUSE:
      return 'neutral';
    case VendorAddressType.OFFICE:
      return 'neutral';
    case VendorAddressType.RETURNS:
      return 'neutral';
    default:
      return 'muted';
  }
}
