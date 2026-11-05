import { Pipe, PipeTransform, inject } from '@angular/core';

import { VendorLookup } from '@shared/utils/vendor-lookup';

/**
 * The shared vendor name+ID projection for rows that expose only
 * `vendor_id` (commissions, invoice line items, payout accounts…): the
 * resolved vendor name, or `#<id>` until the session-wide dropdown lookup
 * resolves (and as its permanent fallback when a vendor is invisible to the
 * current admin).
 *
 * Deliberately `pure: false` for the same reason as {@link TenantNamePipe}:
 * the lookup resolves asynchronously after the first render pass and the
 * revision bump must re-run already-rendered cells.
 */
@Pipe({
  name: 'vendorName',
  standalone: true,
  pure: false,
})
export class VendorNamePipe implements PipeTransform {
  private readonly lookup = inject(VendorLookup);

  transform(vendorId: number | null | undefined): string {
    if (vendorId === null || vendorId === undefined) {
      return '—';
    }
    return this.lookup.nameFor(vendorId) ?? `#${vendorId}`;
  }
}
