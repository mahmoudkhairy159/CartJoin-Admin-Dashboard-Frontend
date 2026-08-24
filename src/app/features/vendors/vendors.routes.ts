import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { VENDOR_PERMISSIONS } from './vendors.permissions';

/** Vendors CRUD routes; subresources live in their own Marketplace features. */
export const vendorsRoutes: Routes = createCrudRoutes({
  namespace: 'vendors',
  permissions: VENDOR_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/vendor-list/vendor-list.component').then(
        (module) => module.VendorListComponent,
      ),
    form: () =>
      import('./pages/vendor-form/vendor-form.component').then(
        (module) => module.VendorFormComponent,
      ),
    detail: () =>
      import('./pages/vendor-detail/vendor-detail.component').then(
        (module) => module.VendorDetailComponent,
      ),
  },
});
