import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { LOYALTY_PERMISSIONS } from './loyalty.permissions';

/**
 * Three sibling screens, one per endpoint — **not** a list → detail → form
 * progression, so `createCrudRoutes` does not apply and there is no `:id`
 * route anywhere.
 *
 * There is deliberately no `risk-alerts/:id`: `Modules/Loyalty` exposes no show
 * route for an alert, so a detail route would have nothing to fetch. The
 * queue's "detail" is an expand-in-place panel rendered from the row already
 * loaded in the table.
 *
 * Each route carries its **own** permission. The three ACL keys are independent
 * (`admin-api.php:39-41`), so an operator may hold one and not the others;
 * `permissionGuard` failure redirects to `/forbidden` and never ends the
 * session.
 */
export const loyaltyRoutes: Routes = [
  {
    path: 'overview',
    loadComponent: () =>
      import('./pages/loyalty-overview/loyalty-overview.component').then(
        (module) => module.LoyaltyOverviewComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.overview,
      title: 'loyalty.overview.title',
      breadcrumb: 'loyalty.overview.title',
    },
  },
  {
    path: 'reconciliation',
    loadComponent: () =>
      import('./pages/loyalty-reconciliation/loyalty-reconciliation.component').then(
        (module) => module.LoyaltyReconciliationComponent,
      ),
    canMatch: [permissionGuard],
    // No leave guard: the run is queued (202) and its findings live in the
    // risk-alert queue, so nothing is lost by navigating away.
    data: {
      permission: LOYALTY_PERMISSIONS.reconcile,
      title: 'loyalty.reconciliation.title',
      breadcrumb: 'loyalty.reconciliation.title',
    },
  },
  {
    path: 'risk-alerts',
    loadComponent: () =>
      import('./pages/loyalty-risk-alerts/loyalty-risk-alerts.component').then(
        (module) => module.LoyaltyRiskAlertsComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: LOYALTY_PERMISSIONS.riskMonitor,
      title: 'loyalty.riskAlerts.title',
      breadcrumb: 'loyalty.riskAlerts.title',
    },
  },
];
