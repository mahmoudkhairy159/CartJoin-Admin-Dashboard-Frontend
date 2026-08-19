import { Routes } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';
import { devToolsGuard } from '@core/guards/dev-tools.guard';
import { permissionGuard } from '@core/guards/permission.guard';
import { PermissionKey } from '@core/authorization/permission-keys';

const rolesShowPermission: PermissionKey = 'roles.show';
const adminsShowPermission: PermissionKey = 'admins.show';

export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('@features/auth/auth.routes').then((module) => module.authRoutes),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () =>
      import('@layout/dashboard-layout/dashboard-layout.component').then(
        (module) => module.DashboardLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('@features/dashboard/dashboard.component').then(
            (module) => module.DashboardComponent,
          ),
        data: { title: 'page.dashboard.title', breadcrumb: 'page.dashboard.title' },
      },
      {
        path: 'profile',
        loadChildren: () =>
          import('@features/profile/profile.routes').then((module) => module.profileRoutes),
      },
      {
        path: 'roles',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/roles/roles.routes').then((module) => module.rolesRoutes),
        data: {
          permission: rolesShowPermission,
          title: 'roles.title',
          breadcrumb: 'roles.title',
        },
      },
      {
        path: 'admins',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/admins/admins.routes').then((module) => module.adminsRoutes),
        data: {
          permission: adminsShowPermission,
          title: 'admins.title',
          breadcrumb: 'admins.title',
        },
      },
      {
        path: 'dev/style-guide',
        canMatch: [devToolsGuard],
        loadComponent: () =>
          import('@dev/style-guide/style-guide.component').then(
            (module) => module.StyleGuideComponent,
          ),
        data: { title: 'Style guide' },
      },
    ],
  },
  {
    path: 'forbidden',
    loadComponent: () =>
      import('@features/forbidden/forbidden.component').then((module) => module.ForbiddenComponent),
    data: { title: 'errors.forbidden.title' },
  },
  {
    path: '**',
    loadComponent: () =>
      import('@features/not-found/not-found.component').then((module) => module.NotFoundComponent),
    data: { title: 'errors.notFound.title' },
  },
];
