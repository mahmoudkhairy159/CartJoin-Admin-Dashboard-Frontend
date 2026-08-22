import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TenantRoleListComponent } from '@features/tenant-roles/pages/tenant-role-list/tenant-role-list.component';

/** Lazily mounts the canonical role list with the surrounding tenant fixed. */
@Component({
  selector: 'app-tenant-roles-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TenantRoleListComponent],
  template: `
    <app-tenant-role-list [scopedTenantId]="tenantId()" [scopedTenantName]="tenantName()" />
  `,
})
export class TenantRolesTabComponent {
  readonly tenantId = input.required<number>();
  readonly tenantName = input.required<string>();
}
