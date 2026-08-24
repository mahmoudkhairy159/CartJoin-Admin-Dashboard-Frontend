import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TenantVendorListComponent } from '@features/tenant-vendors/pages/tenant-vendor-list/tenant-vendor-list.component';

/** Lazily mounts the canonical tenant-vendor list with the surrounding tenant fixed. */
@Component({
  selector: 'app-tenant-vendors-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TenantVendorListComponent],
  template: `
    <app-tenant-vendor-list [scopedTenantId]="tenantId()" [scopedTenantName]="tenantName()" />
  `,
})
export class TenantVendorsTabComponent {
  readonly tenantId = input.required<number>();
  readonly tenantName = input.required<string>();
}
