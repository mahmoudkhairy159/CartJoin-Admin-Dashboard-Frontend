import { Routes } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';

const adminsShowPermission = 'admins.show' satisfies PermissionKey;
const adminsCreatePermission = 'admins.create' satisfies PermissionKey;
const adminsUpdatePermission = 'admins.update' satisfies PermissionKey;

export const adminsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/admin-list/admin-list.component').then((module) => module.AdminListComponent),
    canMatch: [permissionGuard],
    data: {
      permission: adminsShowPermission,
      title: 'admins.list.title',
      breadcrumb: 'admins.title',
    },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/admin-form/admin-form.component').then((module) => module.AdminFormComponent),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: adminsCreatePermission,
      title: 'admins.form.createTitle',
      breadcrumb: 'admins.form.createTitle',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/admin-detail/admin-detail.component').then(
        (module) => module.AdminDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: adminsShowPermission,
      title: 'admins.detail.title',
      breadcrumb: 'admins.detail.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('./pages/admin-form/admin-form.component').then((module) => module.AdminFormComponent),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: adminsUpdatePermission,
      title: 'admins.form.editTitle',
      breadcrumb: 'admins.form.editTitle',
    },
  },
];
