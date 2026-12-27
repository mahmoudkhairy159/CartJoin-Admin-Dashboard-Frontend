import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { STOREFRONT_SETTINGS_PERMISSIONS } from './storefront-settings.permissions';

/**
 * This viewer uses the read-only settings endpoint in
 * `Modules/Storefront/routes/admin-api.php`.
 *
 * There is deliberately no `:id` route: the tenant is not a path segment on
 * this surface, it is the `?tenant_id=` **query** the controller reads
 * (`StorefrontSettingsController.php:40`). The viewer keeps its selection in
 * the URL query (`?tenant=`) for the same reason — a shareable, reload-proof
 * view without inventing a path shape the backend does not have.
 *
 * Storefront settings writes belong to the tenant dashboard.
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
      title: 'storefrontSettings.title',
      breadcrumb: 'storefrontSettings.title',
    },
  },
];
