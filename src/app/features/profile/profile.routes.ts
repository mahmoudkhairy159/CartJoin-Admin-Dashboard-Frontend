import { Routes } from '@angular/router';

import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';

export const profileRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/profile/profile.component').then((module) => module.ProfileComponent),
    canDeactivate: [unsavedChangesGuard],
    data: { title: 'profile.title', breadcrumb: 'profile.title' },
  },
  {
    path: 'change-password',
    loadComponent: () =>
      import('./pages/change-password/change-password.component').then(
        (module) => module.ChangePasswordComponent,
      ),
    canDeactivate: [unsavedChangesGuard],
    data: { title: 'profile.changePassword.title', breadcrumb: 'profile.changePassword.title' },
  },
  {
    path: 'devices',
    loadComponent: () =>
      import('./pages/devices/devices.component').then((module) => module.DevicesComponent),
    data: { title: 'profile.devices.title', breadcrumb: 'profile.devices.title' },
  },
];
