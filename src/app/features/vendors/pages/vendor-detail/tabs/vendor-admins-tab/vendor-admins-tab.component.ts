import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { VendorAdminListComponent } from '@features/vendor-admins/pages/vendor-admin-list/vendor-admin-list.component';

/** Lazily mounts the canonical administrator list with the surrounding vendor fixed. */
@Component({
  selector: 'app-vendor-admins-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VendorAdminListComponent],
  template: `<app-vendor-admin-list [scopedVendorId]="vendorId()" />`,
})
export class VendorAdminsTabComponent {
  readonly vendorId = input.required<number>();
}
