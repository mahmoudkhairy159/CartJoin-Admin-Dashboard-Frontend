import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TaxListComponent } from '@features/taxes/pages/tax-list/tax-list.component';

/** Lazily mounts the canonical tax list with the surrounding tenant fixed. */
@Component({
  selector: 'app-tenant-taxes-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TaxListComponent],
  template: `<app-tax-list [scopedTenantId]="tenantId()" />`,
})
export class TenantTaxesTabComponent {
  readonly tenantId = input.required<number>();
}
