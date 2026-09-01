import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { FLASH_SALE_PERMISSIONS } from './flash-sales.permissions';

/**
 * Oversight shape: list + detail + edit — no create, no delete. `:id/edit` is
 * declared before `:id` resolution matters little here (static `edit` segment
 * vs param), but the guard data differs per route.
 */
export const flashSalesRoutes: Routes = [
  {
    path: '',
    canMatch: [permissionGuard],
    loadComponent: () =>
      import('./pages/flash-sale-list/flash-sale-list.component').then(
        (module) => module.FlashSaleListComponent,
      ),
    data: {
      permission: FLASH_SALE_PERMISSIONS.show,
      title: 'flashSales.list.title',
      breadcrumb: 'flashSales.title',
    },
  },
  {
    path: ':id',
    canMatch: [permissionGuard],
    loadComponent: () =>
      import('./pages/flash-sale-detail/flash-sale-detail.component').then(
        (module) => module.FlashSaleDetailComponent,
      ),
    data: {
      permission: FLASH_SALE_PERMISSIONS.show,
      title: 'flashSales.detail.title',
      breadcrumb: 'flashSales.detail.title',
    },
  },
  {
    path: ':id/edit',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./pages/flash-sale-form/flash-sale-form.component').then(
        (module) => module.FlashSaleFormComponent,
      ),
    data: {
      permission: FLASH_SALE_PERMISSIONS.update,
      title: 'flashSales.form.editTitle',
      breadcrumb: 'flashSales.form.editTitle',
    },
  },
];
