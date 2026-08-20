import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { ROLE_PERMISSIONS } from './roles.permissions';

export const rolesRoutes: Routes = createCrudRoutes({
  namespace: 'roles',
  permissions: ROLE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/role-list/role-list.component').then((module) => module.RoleListComponent),
    form: () =>
      import('./pages/role-form/role-form.component').then((module) => module.RoleFormComponent),
    detail: () =>
      import('./pages/role-detail/role-detail.component').then(
        (module) => module.RoleDetailComponent,
      ),
  },
});
