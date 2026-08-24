import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { VENDOR_ROLE_PERMISSIONS } from './vendor-roles.permissions';

export const vendorRolesRoutes: Routes = createCrudRoutes({
  namespace: 'vendorRoles',
  permissions: VENDOR_ROLE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/vendor-role-list/vendor-role-list.component').then(
        (module) => module.VendorRoleListComponent,
      ),
    form: () =>
      import('./pages/vendor-role-form/vendor-role-form.component').then(
        (module) => module.VendorRoleFormComponent,
      ),
    detail: () =>
      import('./pages/vendor-role-detail/vendor-role-detail.component').then(
        (module) => module.VendorRoleDetailComponent,
      ),
  },
});
