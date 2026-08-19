/**
 * Development: the Angular dev server runs on :4200 while the Laravel backend
 * is served by Apache on :80, so the API is addressed absolutely and
 * cross-origin. The backend's `config/cors.php` allows this and permits the
 * `Authorization` and `Accept-Language` headers the interceptors add.
 *
 * Swapped in for `environment.ts` via `fileReplacements` in angular.json.
 */
export const environment = {
  apiBaseUrl: 'http://localhost:80/api/admin/v1',
  devTools: true as boolean,
} as const;
