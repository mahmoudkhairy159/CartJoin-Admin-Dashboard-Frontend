/**
 * Development: the Angular dev server runs on :4200 while the Laravel backend
 * is served by Apache on :80, so the API is addressed absolutely and
 * cross-origin. The backend's `config/cors.php` allows this and permits the
 * `Authorization` and `Accept-Language` headers the interceptors add.
 *
 * Swapped in for `environment.ts` via `fileReplacements` in angular.json.
 */
export const environment = {
  apiBaseUrl: 'https://app-join-cart.mahmoud-khairy.com/api/admin/v1',
  devTools: true as boolean,
  /**
   * Google Maps JavaScript API key for the branch location picker.
   *
   * Left blank on purpose - paste your own key here (or inject it at build
   * time); it is not committed. Enable Maps JavaScript API, Places API and
   * Geocoding API on the key. While it is empty the picker falls back to
   * plain latitude/longitude number inputs, so the form still works.
   */
  // ⚠️ Local test key — do NOT commit. This file is tracked by git, so a key
  // left here is published with the next commit. Restrict it to
  // http://localhost:4200/* in the Cloud Console and rotate it when done.
  googleMapsApiKey: 'AIzaSyDIxwyX6K43EDDo3yYFmFFVG88tqDB_rkc' as string,
} as const;
