import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { SHIPMENT_PERMISSIONS } from './shipments.permissions';

/**
 * Two routes, mirroring the two admin endpoints. `createCrudRoutes` is
 * deliberately **not** used: shipment create/update/append-event are
 * tenant/vendor-guard endpoints and the admin ACL carries only
 * `shipments.show`.
 */
export const shipmentsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/shipment-list/shipment-list.component').then(
        (module) => module.ShipmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPMENT_PERMISSIONS.show,
      title: 'shipments.list.title',
      breadcrumb: 'shipments.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/shipment-detail/shipment-detail.component').then(
        (module) => module.ShipmentDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPMENT_PERMISSIONS.show,
      title: 'shipments.detail.title',
      breadcrumb: 'shipments.detail.title',
    },
  },
];
