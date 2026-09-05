import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { USER_GROUP_PERMISSIONS } from './user-groups.permissions';

/**
 * Two routes, mirroring the two admin endpoints in
 * `Modules/PriceList/routes/admin-api.php`.
 *
 * `createCrudRoutes` is deliberately **not** used: it emits `new` and
 * `:id/edit` routes and demands `create`/`update` permission keys, and this
 * surface has neither. `config/acl.php` declares exactly one key for this
 * resource — `user_groups.show` — and every write, including membership
 * management, lives on the tenant guard.
 *
 * No `canDeactivate` either: there is no form on this feature to guard.
 */
export const userGroupsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/user-group-list/user-group-list.component').then(
        (module) => module.UserGroupListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: USER_GROUP_PERMISSIONS.show,
      title: 'userGroups.list.title',
      breadcrumb: 'userGroups.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/user-group-detail/user-group-detail.component').then(
        (module) => module.UserGroupDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: USER_GROUP_PERMISSIONS.show,
      title: 'userGroups.detail.title',
      breadcrumb: 'userGroups.detail.title',
    },
  },
];
