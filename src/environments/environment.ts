/**
 * Production default: the API is served from the same origin as the built
 * application, so a relative root avoids CORS entirely. The development
 * override lives in `environment.development.ts`.
 */
export const environment = {
  apiBaseUrl: '/api/admin/v1',
  devTools: false as boolean,
} as const;
