import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TENANT_SETTINGS_PERMISSIONS } from '@features/tenant-settings/tenant-settings.permissions';
import { createCrudRoutes } from '@shared/utils/crud-routes';
import { TENANT_PERMISSIONS } from './tenants.permissions';

/**
 * Tenants CRUD plus replace-all working-hours and owners editors pre-filled
 * from the tenant show response.
 * Both editors are gated on `tenants.update` and carry unsavedChangesGuard.
 */
export const tenantsRoutes: Routes = [
  ...createCrudRoutes({
    namespace: 'tenants',
    permissions: TENANT_PERMISSIONS,
    loaders: {
      list: () =>
        import('./pages/tenant-list/tenant-list.component').then(
          (module) => module.TenantListComponent,
        ),
      form: () =>
        import('./pages/tenant-form/tenant-form.component').then(
          (module) => module.TenantFormComponent,
        ),
      detail: () =>
        import('./pages/tenant-detail/tenant-detail.component').then(
          (module) => module.TenantDetailComponent,
        ),
    },
  }),
  {
    path: ':id/working-hours',
    loadComponent: () =>
      import('./pages/tenant-working-hours/tenant-working-hours.component').then(
        (module) => module.TenantWorkingHoursComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TENANT_PERMISSIONS.update,
      title: 'tenants.workingHours.title',
      breadcrumb: 'tenants.workingHours.title',
    },
  },
  {
    path: ':id/owners',
    loadComponent: () =>
      import('./pages/tenant-owners/tenant-owners.component').then(
        (module) => module.TenantOwnersComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TENANT_PERMISSIONS.update,
      title: 'tenants.owners.title',
      breadcrumb: 'tenants.owners.title',
    },
  },
  {
    path: ':id/settings',
    loadComponent: () =>
      import('@features/tenant-settings/pages/tenant-settings-editor/tenant-settings-editor.component').then(
        (module) => module.TenantSettingsEditorComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TENANT_SETTINGS_PERMISSIONS.show,
      title: 'tenantSettings.title',
      breadcrumb: 'tenantSettings.title',
    },
  },
];
