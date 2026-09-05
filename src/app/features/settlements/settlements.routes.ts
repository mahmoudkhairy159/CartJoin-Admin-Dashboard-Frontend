import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { PAYOUT_PERMISSIONS, SETTLEMENT_PERMISSIONS } from './settlements.permissions';

/**
 * Two independent list routes, one per admin index endpoint, each guarded by
 * the key its endpoint really enforces.
 *
 * `createCrudRoutes` is deliberately **not** used and there is **no `:id`
 * route** on either resource: `Modules/SettlementPayout/routes/admin-api.php`
 * declares no show endpoint for settlements or payouts, so a detail route
 * would have nothing to fetch. Row-level depth is an in-place details panel
 * rendered from the already-loaded row instead (settlements.md).
 *
 * The orchestrator mounts these under `/settlements` and `/payouts`; both
 * arrays are exported separately because the two paths are siblings, not a
 * parent and a child.
 */
export const settlementsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/settlement-list/settlement-list.component').then(
        (module) => module.SettlementListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SETTLEMENT_PERMISSIONS.showAll,
      title: 'settlements.list.title',
      breadcrumb: 'settlements.title',
    },
  },
];

export const payoutsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/payout-list/payout-list.component').then(
        (module) => module.PayoutListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      // NOT `payouts.show-all` — that ACL key has no route behind it.
      permission: PAYOUT_PERMISSIONS.reconcile,
      title: 'payouts.list.title',
      breadcrumb: 'payouts.title',
    },
  },
];
