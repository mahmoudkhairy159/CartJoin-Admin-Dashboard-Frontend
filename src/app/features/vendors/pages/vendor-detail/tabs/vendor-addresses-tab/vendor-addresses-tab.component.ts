import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { VendorAddressListComponent } from '@features/vendor-addresses/pages/vendor-address-list/vendor-address-list.component';

@Component({
  selector: 'app-vendor-addresses-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VendorAddressListComponent],
  template: ` <app-vendor-address-list [vendorId]="vendorId()" [vendorName]="vendorName()" /> `,
})
export class VendorAddressesTabComponent {
  readonly vendorId = input.required<number>();
  readonly vendorName = input.required<string>();
}
