import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { VendorRoleListComponent } from '@features/vendor-roles/pages/vendor-role-list/vendor-role-list.component';

/** Lazily mounts the canonical role list with the surrounding vendor fixed. */
@Component({
  selector: 'app-vendor-roles-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VendorRoleListComponent],
  template: `
    <app-vendor-role-list [scopedVendorId]="vendorId()" [scopedVendorName]="vendorName()" />
  `,
})
export class VendorRolesTabComponent {
  readonly vendorId = input.required<number>();
  readonly vendorName = input.required<string>();
}
