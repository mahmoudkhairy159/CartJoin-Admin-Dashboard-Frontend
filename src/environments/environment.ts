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
   * NOT committed - a real key must never land in git. Enable Maps
   * JavaScript API, Places API and Geocoding API on a key restricted by
   * HTTP referrer, and inject it at build/deploy time. While it is empty
   * the picker falls back to plain latitude/longitude number inputs.
   */
  googleMapsApiKey: '' as string,
} as const;
