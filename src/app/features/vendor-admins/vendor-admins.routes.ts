import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { VENDOR_ADMIN_PERMISSIONS } from './vendor-admins.permissions';

export const vendorAdminsRoutes: Routes = createCrudRoutes({
  namespace: 'vendorAdmins',
  permissions: VENDOR_ADMIN_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/vendor-admin-list/vendor-admin-list.component').then(
        (module) => module.VendorAdminListComponent,
      ),
    form: () =>
      import('./pages/vendor-admin-form/vendor-admin-form.component').then(
        (module) => module.VendorAdminFormComponent,
      ),
    detail: () =>
      import('./pages/vendor-admin-detail/vendor-admin-detail.component').then(
        (module) => module.VendorAdminDetailComponent,
      ),
  },
});
