import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GeoListComponent } from '../../../geo-list/geo-list.component';

/** Lazily mounts the states list with the surrounding country fixed. */
@Component({
  selector: 'app-geo-states-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GeoListComponent],
  template: `<app-geo-list level="state" [scopedCountryId]="countryId()" />`,
})
export class GeoStatesTabComponent {
  readonly countryId = input.required<number>();
}
