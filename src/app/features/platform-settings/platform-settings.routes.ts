import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { PLATFORM_SETTINGS_PERMISSIONS } from './platform-settings.permissions';

const loadPlatformSettings = () =>
  import('./pages/platform-settings-page/platform-settings-page.component').then(
    (module) => module.PlatformSettingsPageComponent,
  );

export const platformSettingsRoutes: Routes = [
  {
    path: '',
    loadComponent: loadPlatformSettings,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: PLATFORM_SETTINGS_PERMISSIONS.show,
      title: 'platformSettings.title',
      breadcrumb: 'platformSettings.title',
    },
  },
];
