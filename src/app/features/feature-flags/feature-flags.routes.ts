import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { FEATURE_FLAG_PERMISSIONS } from './feature-flags.permissions';

const loadFeatureFlags = () =>
  import('./pages/feature-flags-page/feature-flags-page.component').then(
    (module) => module.FeatureFlagsPageComponent,
  );

export const featureFlagsRoutes: Routes = [
  {
    path: '',
    loadComponent: loadFeatureFlags,
    canMatch: [permissionGuard],
    data: {
      permission: FEATURE_FLAG_PERMISSIONS.show,
      title: 'featureFlags.title',
      breadcrumb: 'featureFlags.title',
    },
  },
];
