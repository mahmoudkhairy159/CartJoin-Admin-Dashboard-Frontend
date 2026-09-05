import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { RETURN_PERMISSIONS } from './returns.permissions';

/**
 * Two routes, mirroring the two admin endpoints. `createCrudRoutes` is
 * deliberately **not** used: return approve/reject/receive/restock/refund are
 * tenant-guard endpoints and the admin ACL carries only `returns.show`.
 */
export const returnsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/return-list/return-list.component').then(
        (module) => module.ReturnListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: RETURN_PERMISSIONS.show,
      title: 'returns.list.title',
      breadcrumb: 'returns.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/return-detail/return-detail.component').then(
        (module) => module.ReturnDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: RETURN_PERMISSIONS.show,
      title: 'returns.detail.title',
      breadcrumb: 'returns.detail.title',
    },
  },
];
