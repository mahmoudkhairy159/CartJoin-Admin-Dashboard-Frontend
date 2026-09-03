import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { PAYMENT_PERMISSIONS } from './payments.permissions';

/**
 * Two routes, mirroring the two admin endpoints. `createCrudRoutes` is
 * deliberately **not** used: it emits `new` and `:id/edit` routes and demands
 * `create`/`update` permission keys, and Payments has neither an editing
 * screen nor those keys — `payments.transactions.show` is the only admin ACL
 * key with a route behind it.
 */
export const paymentsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/payment-list/payment-list.component').then(
        (module) => module.PaymentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PAYMENT_PERMISSIONS.show,
      title: 'payments.list.title',
      breadcrumb: 'payments.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/payment-detail/payment-detail.component').then(
        (module) => module.PaymentDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PAYMENT_PERMISSIONS.show,
      title: 'payments.detail.title',
      breadcrumb: 'payments.detail.title',
    },
  },
];
