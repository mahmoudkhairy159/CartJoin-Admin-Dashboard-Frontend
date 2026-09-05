import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { INVENTORY_PERMISSIONS } from './inventory.permissions';

/**
 * A single route, mirroring the single admin endpoint
 * (`GET /inventory/balances`). No `:id` child route — the module has no show
 * endpoint (`admin-dashboard-frontend-documentation/features/inventory.md`).
 */
export const inventoryRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/inventory-balance-list/inventory-balance-list.component').then(
        (module) => module.InventoryBalanceListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVENTORY_PERMISSIONS.show,
      title: 'inventoryBalances.list.title',
      breadcrumb: 'inventoryBalances.title',
    },
  },
];
