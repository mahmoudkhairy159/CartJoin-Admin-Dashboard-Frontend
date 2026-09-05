import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { STOREFRONT_SETTINGS_PERMISSIONS } from './storefront-settings.permissions';

/**
 * **One** route, because the module exposes one endpoint
 * (`Modules/Storefront/routes/admin-api.php:21`).
 *
 * There is deliberately no `:id` route: the tenant is not a path segment on
 * this surface, it is the `?tenant_id=` **query** the controller reads
 * (`StorefrontSettingsController.php:40`). The viewer keeps its selection in
 * the URL query (`?tenant=`) for the same reason — a shareable, reload-proof
 * view without inventing a path shape the backend does not have.
 *
 * No form route and no export route: the guard has no write endpoint and no
 * export endpoint at all.
 */
export const storefrontSettingsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/storefront-settings-viewer/storefront-settings-viewer.component').then(
        (module) => module.StorefrontSettingsViewerComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: STOREFRONT_SETTINGS_PERMISSIONS.show,
      title: 'storefrontSettings.viewer.title',
      breadcrumb: 'storefrontSettings.title',
    },
  },
];
