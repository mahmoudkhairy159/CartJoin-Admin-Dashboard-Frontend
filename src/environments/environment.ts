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
   * Enable Maps JavaScript API, Places API and Geocoding API on the key and
   * restrict it by HTTP referrer in the Cloud Console. While it is empty the
   * picker falls back to plain latitude/longitude number inputs.
   */
  googleMapsApiKey: 'AIzaSyDIxwyX6K43EDDo3yYFmFFVG88tqDB_rkc' as string,
} as const;
