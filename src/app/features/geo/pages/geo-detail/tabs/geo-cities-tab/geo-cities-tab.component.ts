import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GeoListComponent } from '../../../geo-list/geo-list.component';

/**
 * Lazily mounts the cities list scoped to a country and/or state.
 *
 * Country detail passes only `countryId` (state filter stays available). State
 * detail passes both so the parent cascade is fixed.
 */
@Component({
  selector: 'app-geo-cities-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GeoListComponent],
  template: `
    <app-geo-list
      level="city"
      [scopedCountryId]="countryId()"
      [scopedStateId]="stateId()"
    />
  `,
})
export class GeoCitiesTabComponent {
  readonly countryId = input<number | null>(null);
  readonly stateId = input<number | null>(null);
}
