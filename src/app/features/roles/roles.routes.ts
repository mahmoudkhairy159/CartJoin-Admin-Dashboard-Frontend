import { Routes } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';

const rolesShowPermission = 'roles.show' satisfies PermissionKey;
const rolesCreatePermission = 'roles.create' satisfies PermissionKey;
const rolesUpdatePermission = 'roles.update' satisfies PermissionKey;

export const rolesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/role-list/role-list.component').then((module) => module.RoleListComponent),
    canMatch: [permissionGuard],
    data: {
      permission: rolesShowPermission,
      title: 'roles.list.title',
      breadcrumb: 'roles.title',
    },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/role-form/role-form.component').then((module) => module.RoleFormComponent),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: rolesCreatePermission,
      title: 'roles.form.createTitle',
      breadcrumb: 'roles.form.createTitle',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/role-detail/role-detail.component').then(
        (module) => module.RoleDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: rolesShowPermission,
      title: 'roles.detail.title',
      breadcrumb: 'roles.detail.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('./pages/role-form/role-form.component').then((module) => module.RoleFormComponent),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: rolesUpdatePermission,
      title: 'roles.form.editTitle',
      breadcrumb: 'roles.form.editTitle',
    },
  },
];
