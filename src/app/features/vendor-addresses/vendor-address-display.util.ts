import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip tone for `VendorAddressType`. The four types are not interchangeable
 * labels — they carry different operational weight, so each gets its own hue
 * rather than the single cobalt the column used to render:
 *
 * - `LEGAL`     → `info`     — the registered address; informational-positive,
 *                              the one that appears on documents.
 * - `WAREHOUSE` → `progress` — where goods physically move through.
 * - `OFFICE`    → `neutral`  — plain informational, no operational weight.
 * - `RETURNS`   → `caution`  — reverse logistics; the house tone for a
 *                              reversal (see `commissionStatusVariant`).
 *
 * `warning` is deliberately absent: it sits next to `caution` in both themes
 * and the two would be indistinguishable on adjacent rows. An unrecognised or
 * null type falls to `muted` rather than to a colour that implies a meaning.
 */
export function vendorAddressTypeVariant(
  type: VendorAddressType | null | undefined,
): StatusChipVariant {
  switch (type) {
    case VendorAddressType.LEGAL:
      return 'info';
    case VendorAddressType.WAREHOUSE:
      return 'progress';
    case VendorAddressType.OFFICE:
      return 'neutral';
    case VendorAddressType.RETURNS:
      return 'caution';
    default:
      return 'muted';
  }
}
