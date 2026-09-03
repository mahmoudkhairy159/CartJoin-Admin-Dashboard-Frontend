import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REFUND_PERMISSIONS } from './refunds.permissions';

/**
 * Two routes, mirroring the two admin endpoints. `createCrudRoutes` is
 * deliberately **not** used: refund create/settle/withdraw are tenant-guard
 * endpoints and the admin ACL carries only `refunds.show`.
 */
export const refundsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/refund-list/refund-list.component').then(
        (module) => module.RefundListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REFUND_PERMISSIONS.show,
      title: 'refunds.list.title',
      breadcrumb: 'refunds.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/refund-detail/refund-detail.component').then(
        (module) => module.RefundDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REFUND_PERMISSIONS.show,
      title: 'refunds.detail.title',
      breadcrumb: 'refunds.detail.title',
    },
  },
];
