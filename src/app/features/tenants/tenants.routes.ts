import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { TENANT_PERMISSIONS } from './tenants.permissions';

/**
 * The four routes of the tenants feature — list, create, detail, edit. The
 * working-hours and owners editors are deferred under D-001 and deliberately
 * have no route here.
 */
export const tenantsRoutes: Routes = createCrudRoutes({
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
});
