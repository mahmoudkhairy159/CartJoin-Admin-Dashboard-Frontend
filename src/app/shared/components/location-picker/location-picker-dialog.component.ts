import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { DecimalPipe } from '@angular/common';
import { GoogleMap, MapMarker } from '@angular/google-maps';
import { TranslatePipe } from '@ngx-translate/core';

import { GeocodedAddresses, GeocodingService, LatLng } from '@core/maps/geocoding.service';
import { GoogleMapsLoader } from '@core/maps/google-maps-loader.service';

export interface LocationPickerDialogData {
  /** Where to open the map; omitted for a branch with no coordinates yet. */
  initial: LatLng | null;
  /** Locales to reverse-geocode into, in the order the form declares them. */
  locales: readonly string[];
}

export interface LocationPickerResult extends LatLng {
  /** Reverse-geocoded street address per locale; may be empty. */
  addresses: GeocodedAddresses;
}

/** Cairo — a sensible default view for a platform whose tenants are Egyptian. */
const DEFAULT_CENTER = { lat: 30.0444, lng: 31.2357 };
const DEFAULT_ZOOM = 11;
const PICKED_ZOOM = 15;

/**
 * Map dialog for choosing a branch's coordinates.
 *
 * Ported from Tagus's `create-dialog-box` chrome (title row + close button,
 * body, right-aligned `gray` cancel / `tagus` confirm pair), the same shell
 * `confirm-dialog` and `import-dialog` use.
 *
 * Nothing is written back until **Confirm location** — clicking around the map
 * only moves the local marker, so a mis-click costs nothing.
 */
@Component({
  selector: 'app-location-picker-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    GoogleMap,
    MapMarker,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    TranslatePipe,
  ],
  template: `<p data-testid="bisect-marker">BISECT: dialog opened, status={{ status() }}</p>`,
  styles: `
    .location-picker-dialog__search {
      position: relative;
      margin-bottom: 14px;
    }

    .location-picker-dialog__search i {
      position: absolute;
      top: 50%;
      inset-inline-start: 13px;
      transform: translateY(-50%);
      color: #a9a9c8;
      font-size: 17px;
      line-height: 1;
    }

    .location-picker-dialog__search input {
      width: 100%;
      height: 41px;
      padding-inline: 38px 14px;
      background-color: var(--whiteColor);
      border: 1px solid #b1b5c3;
      border-radius: 8px;
      color: var(--blackColor);
      font-size: 14px;
      outline: 0;
      transition: var(--transition);
    }

    .location-picker-dialog__search input:focus-visible {
      border-color: var(--heraBlueColor);
    }

    .location-picker-dialog__manual {
      margin-top: 4px;
    }

    .location-picker-dialog__manual-label {
      display: block;
      margin-bottom: 6px;
      color: var(--paragraphColor);
      font-size: 12px;
    }

    .location-picker-dialog__manual-input {
      width: 100%;
      height: 41px;
      padding-inline: 12px;
      background-color: var(--whiteColor);
      border: 1px solid #b1b5c3;
      border-radius: 8px;
      color: var(--blackColor);
      font-size: 14px;
      outline: 0;
    }

    :host-context(body.dark-theme) .location-picker-dialog__manual-input {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.1);
      color: var(--whiteColor);
    }

    .location-picker-dialog__hint,
    .location-picker-dialog__state {
      margin: 12px 0 0;
      color: var(--paragraphColor);
      font-size: 13px;
    }

    .location-picker-dialog__address {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 2px;
      color: var(--blackColor);
      font-weight: 500;
    }

    .location-picker-dialog__address i {
      flex: 0 0 auto;
      color: var(--dangerColor);
      font-size: 15px;
    }

    .location-picker-dialog__coords {
      margin: 0;
      font-size: 12px;
      opacity: 0.75;
    }

    :host-context(body.dark-theme) .location-picker-dialog__address {
      color: var(--whiteColor);
    }

    :host-context(body.dark-theme) .location-picker-dialog__search input {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.1);
      color: var(--whiteColor);
    }
  `,
})
export class LocationPickerDialogComponent implements AfterViewInit, OnDestroy {
  private readonly dialogRef =
    inject<MatDialogRef<LocationPickerDialogComponent, LocationPickerResult | undefined>>(
      MatDialogRef,
    );
  private readonly loader = inject(GoogleMapsLoader);
  private readonly geocoding = inject(GeocodingService);

  readonly data = inject<LocationPickerDialogData>(MAT_DIALOG_DATA);
  readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');

  readonly status = signal<'loading' | 'ready' | 'error' | 'unconfigured'>('loading');
  readonly confirming = signal(false);
  readonly marker = signal<google.maps.LatLngLiteral | null>(
    this.data.initial
      ? { lat: this.data.initial.latitude, lng: this.data.initial.longitude }
      : null,
  );

  readonly center = computed(() => this.marker() ?? DEFAULT_CENTER);
  readonly zoom = signal(this.data.initial ? PICKED_ZOOM : DEFAULT_ZOOM);

  /** Address shown under the map for the current pin; null until resolved. */
  readonly previewAddress = signal<string | null>(null);
  readonly previewing = signal(false);
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private previewToken = 0;

  readonly markerOptions: google.maps.MarkerOptions = { draggable: true };

  readonly mapOptions: google.maps.MapOptions = {
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
  };

  constructor() {
    void this.loader.load().then((ready) => {
      this.status.set(ready ? 'ready' : this.loader.isConfigured ? 'error' : 'unconfigured');
      if (ready) {
        // An existing branch opens with its pin already placed; resolve what
        // it points at rather than leaving the preview blank until it moves.
        if (this.marker()) {
          this.schedulePreview();
        }
        // The search box only exists once `status` flips to 'ready', so it is
        // wired on the next tick rather than in ngAfterViewInit.
        queueMicrotask(() => this.attachSearchBox());
      }
    });
  }

  ngAfterViewInit(): void {
    this.attachSearchBox();
  }

  pick(event: google.maps.MapMouseEvent): void {
    const position = event.latLng;
    if (!position) {
      return;
    }

    this.marker.set({ lat: position.lat(), lng: position.lng() });
    this.schedulePreview();
  }

  /**
   * Debounced so dragging a pin across the map costs one Geocoding call, not
   * one per frame. Only the newest request may write the result.
   */
  private schedulePreview(): void {
    if (this.status() !== 'ready') {
      return;
    }

    this.previewAddress.set(null);
    this.previewing.set(true);

    if (this.previewTimer !== null) {
      clearTimeout(this.previewTimer);
    }

    const token = ++this.previewToken;
    this.previewTimer = setTimeout(() => {
      this.previewTimer = null;
      const position = this.marker();
      if (!position) {
        this.previewing.set(false);
        return;
      }

      const locale = this.data.locales[0] ?? 'en';
      void this.geocoding
        .reverseGeocode({ latitude: position.lat, longitude: position.lng }, [locale])
        .then((addresses) => {
          if (token !== this.previewToken) {
            return;
          }
          this.previewAddress.set(addresses[locale] ?? null);
          this.previewing.set(false);
        });
    }, 400);
  }

  async confirm(): Promise<void> {
    const position = this.marker();
    if (!position || this.confirming()) {
      return;
    }

    this.confirming.set(true);

    const point: LatLng = { latitude: position.lat, longitude: position.lng };
    // Coordinates are the contract; the addresses are a convenience. If
    // geocoding fails — or the SDK never loaded — the operator still keeps
    // the point they set.
    const addresses =
      this.status() === 'ready'
        ? await this.geocoding.reverseGeocode(point, this.data.locales)
        : {};

    this.dialogRef.close({ ...point, addresses });
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }

  ngOnDestroy(): void {
    if (this.previewTimer !== null) {
      clearTimeout(this.previewTimer);
    }
  }

  /** No-map fallback: each coordinate typed independently. */
  setManual(bound: 'lat' | 'lng', event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const parsed = raw === '' ? null : Number(raw);

    if (parsed === null || !Number.isFinite(parsed)) {
      // Half a coordinate is not a location — clear the pair so Confirm
      // stays disabled rather than submitting a partial point.
      this.marker.set(null);
      return;
    }

    const current = this.marker();
    this.marker.set({
      lat: bound === 'lat' ? parsed : (current?.lat ?? 0),
      lng: bound === 'lng' ? parsed : (current?.lng ?? 0),
    });
  }

  private attachSearchBox(): void {
    const input = this.searchBox()?.nativeElement;
    if (!input || this.status() !== 'ready' || input.dataset['bound'] === 'true') {
      return;
    }
    input.dataset['bound'] = 'true';

    const autocomplete = new google.maps.places.Autocomplete(input, {
      fields: ['geometry'],
    });

    autocomplete.addListener('place_changed', () => {
      const location = autocomplete.getPlace().geometry?.location;
      if (!location) {
        return;
      }

      this.marker.set({ lat: location.lat(), lng: location.lng() });
      this.zoom.set(PICKED_ZOOM);
      this.schedulePreview();
    });
  }
}
