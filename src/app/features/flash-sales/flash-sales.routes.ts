import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { FLASH_SALE_PERMISSIONS } from './flash-sales.permissions';
export const flashSalesRoutes: Routes = [
  { path: '', loadComponent: () => import('./pages/flash-sale-list/flash-sale-list.component').then((module) => module.FlashSaleListComponent), canMatch: [permissionGuard], data: { permission: FLASH_SALE_PERMISSIONS.show, title: 'flashSales.list.title', breadcrumb: 'flashSales.title' } },
  { path: ':id', loadComponent: () => import('./pages/flash-sale-detail/flash-sale-detail.component').then((module) => module.FlashSaleDetailComponent), canMatch: [permissionGuard], data: { permission: FLASH_SALE_PERMISSIONS.show, title: 'flashSales.detail.title', breadcrumb: 'flashSales.detail.title' } },
  { path: ':id/edit', loadComponent: () => import('./pages/flash-sale-form/flash-sale-form.component').then((module) => module.FlashSaleFormComponent), canMatch: [permissionGuard], canDeactivate: [unsavedChangesGuard], data: { permission: FLASH_SALE_PERMISSIONS.update, title: 'flashSales.form.editTitle', breadcrumb: 'flashSales.form.editTitle' } },
];
