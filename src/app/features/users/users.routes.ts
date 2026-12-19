import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { USERS_PERMISSIONS } from './users.permissions';

export const usersRoutes: Routes = [
  {
    path: 'closed',
    canMatch: [permissionGuard],
    data: { permission: USERS_PERMISSIONS.update, title: 'users.closure.title' },
    loadComponent: () =>
      import('./pages/closed-customer.component').then((module) => module.ClosedCustomerComponent),
  },
  {
    path: 'duplicate-cases',
    canMatch: [permissionGuard],
    data: { permission: 'users.duplicate_review', title: 'users.duplicates.title' },
    loadComponent: () =>
      import('./pages/duplicate-customers.component').then(
        (module) => module.DuplicateCustomersComponent,
      ),
  },
  ...createCrudRoutes({
    namespace: 'users',
    permissions: USERS_PERMISSIONS,
    loaders: {
      list: () =>
        import('./pages/user-list/user-list.component').then((module) => module.UserListComponent),
      form: () =>
        import('./pages/user-form/user-form.component').then((module) => module.UserFormComponent),
      detail: () =>
        import('./pages/user-detail/user-detail.component').then(
          (module) => module.UserDetailComponent,
        ),
    },
  }),
];
