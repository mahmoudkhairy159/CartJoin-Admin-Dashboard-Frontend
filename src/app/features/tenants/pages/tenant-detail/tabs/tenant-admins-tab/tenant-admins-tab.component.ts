import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TenantAdminListComponent } from '@features/tenant-admins/pages/tenant-admin-list/tenant-admin-list.component';

/** Lazily mounts the canonical administrator list with the surrounding tenant fixed. */
@Component({
  selector: 'app-tenant-admins-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TenantAdminListComponent],
  template: `<app-tenant-admin-list [scopedTenantId]="tenantId()" />`,
})
export class TenantAdminsTabComponent {
  readonly tenantId = input.required<number>();
}
