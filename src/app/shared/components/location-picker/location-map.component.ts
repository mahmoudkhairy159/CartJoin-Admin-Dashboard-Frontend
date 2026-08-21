import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { GoogleMap, MapMarker } from '@angular/google-maps';
import { TranslatePipe } from '@ngx-translate/core';

import { GoogleMapsLoader } from '@core/maps/google-maps-loader.service';

/**
 * Read-only map showing one point — the "show" half of the location picker.
 *
 * Interaction is off by design: this is a detail screen, and a draggable map
 * that discards its own changes is worse than a static one. With no Maps key
 * configured it renders nothing, leaving the caller's coordinate text as the
 * only display.
 */
@Component({
  selector: 'app-location-map',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GoogleMap, MapMarker, TranslatePipe],
  template: `
    @if (ready()) {
      <google-map
        [height]="height()"
        width="100%"
        [center]="center()"
        [zoom]="zoom()"
        [options]="mapOptions"
      >
        <map-marker [position]="center()" [options]="markerOptions" />
      </google-map>
    } @else if (loader.isConfigured) {
      <p class="location-map__state">{{ 'locationPicker.loading' | translate }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .location-map__state {
      margin: 0;
      color: var(--paragraphColor);
      font-size: 13px;
    }
  `,
})
export class LocationMapComponent {
  readonly loader = inject(GoogleMapsLoader);

  readonly latitude = input.required<number>();
  readonly longitude = input.required<number>();
  readonly height = input('220px');
  readonly zoom = input(15);

  private readonly loaded = signal(false);

  readonly ready = computed(() => this.loaded());
  readonly center = computed(() => ({ lat: this.latitude(), lng: this.longitude() }));

  readonly mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    gestureHandling: 'none',
    keyboardShortcuts: false,
    clickableIcons: false,
  };

  readonly markerOptions: google.maps.MarkerOptions = { clickable: false };

  constructor() {
    void this.loader.load().then((ready) => this.loaded.set(ready));
  }
}
