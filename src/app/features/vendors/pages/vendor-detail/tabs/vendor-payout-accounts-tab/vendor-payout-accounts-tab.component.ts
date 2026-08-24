import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { VendorPayoutAccountListComponent } from '@features/vendor-payout-accounts/pages/vendor-payout-account-list/vendor-payout-account-list.component';

@Component({
  selector: 'app-vendor-payout-accounts-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VendorPayoutAccountListComponent],
  template: `
    <app-vendor-payout-account-list [vendorId]="vendorId()" [vendorName]="vendorName()" />
  `,
})
export class VendorPayoutAccountsTabComponent {
  readonly vendorId = input.required<number>();
  readonly vendorName = input.required<string>();
}
