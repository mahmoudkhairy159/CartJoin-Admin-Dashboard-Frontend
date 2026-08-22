import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TenantBranchListComponent } from '@features/tenant-branches/pages/tenant-branch-list/tenant-branch-list.component';

/** Lazily mounts the canonical branch list with the surrounding tenant fixed. */
@Component({
  selector: 'app-tenant-branches-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TenantBranchListComponent],
  template: `<app-tenant-branch-list [scopedTenantId]="tenantId()" />`,
})
export class TenantBranchesTabComponent {
  readonly tenantId = input.required<number>();
}
