import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { ORDER_PERMISSIONS } from './orders.permissions';

/**
 * Two routes, mirroring the two admin endpoints. `createCrudRoutes` is
 * deliberately **not** used: it emits `new` and `:id/edit` routes and demands
 * `create`/`update` permission keys, and Orders has neither an editing screen
 * nor those ACL keys — `orders.show` is the module's only permission.
 */
export const ordersRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/order-list/order-list.component').then((module) => module.OrderListComponent),
    canMatch: [permissionGuard],
    data: {
      permission: ORDER_PERMISSIONS.show,
      title: 'orders.list.title',
      breadcrumb: 'orders.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/order-detail/order-detail.component').then(
        (module) => module.OrderDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: ORDER_PERMISSIONS.show,
      title: 'orders.detail.title',
      breadcrumb: 'orders.detail.title',
    },
  },
];
