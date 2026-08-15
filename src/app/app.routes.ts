import { Routes } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';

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
