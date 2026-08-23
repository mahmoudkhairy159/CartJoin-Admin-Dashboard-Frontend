import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TaxListComponent } from '@features/taxes/pages/tax-list/tax-list.component';

@Component({
  selector: 'app-geo-taxes-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TaxListComponent],
  template: `<app-tax-list [scopedCountryId]="countryId()" />`,
})
export class GeoTaxesTabComponent {
  readonly countryId = input.required<number>();
}
