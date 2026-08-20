import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { ADMIN_PERMISSIONS } from './admins.permissions';

export const adminsRoutes: Routes = createCrudRoutes({
  namespace: 'admins',
  permissions: ADMIN_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/admin-list/admin-list.component').then((module) => module.AdminListComponent),
    form: () =>
      import('./pages/admin-form/admin-form.component').then((module) => module.AdminFormComponent),
    detail: () =>
      import('./pages/admin-detail/admin-detail.component').then(
        (module) => module.AdminDetailComponent,
      ),
  },
});
