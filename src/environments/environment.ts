/**
 * Production default: the API is served from the same origin as the built
 * application, so a relative root avoids CORS entirely. The development
 * override lives in `environment.development.ts`.
 */
export const environment = {
  apiBaseUrl: '/api/admin/v1',
  devTools: false as boolean,
  /**
   * Google Maps JavaScript API key for the branch location picker.
   *
   * Left blank on purpose - paste your own key here (or inject it at build
   * time); it is not committed. Enable Maps JavaScript API, Places API and
   * Geocoding API on the key. While it is empty the picker falls back to
   * plain latitude/longitude number inputs, so the form still works.
   */
  googleMapsApiKey: '' as string,
} as const;
