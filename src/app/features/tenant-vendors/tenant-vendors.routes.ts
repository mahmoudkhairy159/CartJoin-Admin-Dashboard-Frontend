import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TENANT_VENDOR_PERMISSIONS } from './tenant-vendors.permissions';

export const tenantVendorsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/tenant-vendor-list/tenant-vendor-list.component').then(
        (module) => module.TenantVendorListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: TENANT_VENDOR_PERMISSIONS.show,
      title: 'tenantVendors.list.title',
      breadcrumb: 'tenantVendors.title',
    },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/tenant-vendor-form/tenant-vendor-form.component').then(
        (module) => module.TenantVendorFormComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TENANT_VENDOR_PERMISSIONS.create,
      title: 'tenantVendors.form.createTitle',
      breadcrumb: 'tenantVendors.form.createTitle',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/tenant-vendor-detail/tenant-vendor-detail.component').then(
        (module) => module.TenantVendorDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: TENANT_VENDOR_PERMISSIONS.show,
      title: 'tenantVendors.detail.title',
      breadcrumb: 'tenantVendors.detail.title',
    },
  },
];
