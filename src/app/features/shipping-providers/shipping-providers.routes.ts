import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { SHIPPING_PROVIDER_PERMISSIONS } from './shipping-providers.permissions';

/**
 * Standard four-route CRUD shape — list/create/detail/edit, all guarded by
 * `permissionGuard`, both form routes carrying `unsavedChangesGuard`. Unlike
 * Shipments/Returns (oversight, read-only), Shipping Providers is a genuine
 * writable registry: all four `ShippingProviderController` routes exist and
 * are independently permissioned.
 */
export const shippingProvidersRoutes: Routes = createCrudRoutes({
  namespace: 'shippingProviders',
  permissions: SHIPPING_PROVIDER_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/shipping-provider-list/shipping-provider-list.component').then(
        (module) => module.ShippingProviderListComponent,
      ),
    form: () =>
      import('./pages/shipping-provider-form/shipping-provider-form.component').then(
        (module) => module.ShippingProviderFormComponent,
      ),
    detail: () =>
      import('./pages/shipping-provider-detail/shipping-provider-detail.component').then(
        (module) => module.ShippingProviderDetailComponent,
      ),
  },
});
