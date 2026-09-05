import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { GIFT_CARD_PERMISSIONS } from './gift-cards.permissions';

/**
 * Three sibling report screens, one per endpoint. `createCrudRoutes` is
 * deliberately not used: there is no list/detail/new/edit shape here and no
 * create/update permission keys to satisfy.
 *
 * Each route carries **its own** permission key. The three ACL keys are granted
 * independently, so an operator with `gift-cards.show` but not
 * `gift-cards.reconcile` sees the overview and never the reconciliation route.
 * There is no index route: the parent registration should redirect to
 * `overview` (see the feature notes) rather than render a fourth screen.
 */
export const giftCardsRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'overview',
  },
  {
    path: 'overview',
    loadComponent: () =>
      import('./pages/gift-card-overview/gift-card-overview.component').then(
        (module) => module.GiftCardOverviewComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.show,
      title: 'giftCards.overview.title',
      breadcrumb: 'giftCards.overview.title',
    },
  },
  {
    path: 'reconciliation',
    loadComponent: () =>
      import('./pages/gift-card-reconciliation/gift-card-reconciliation.component').then(
        (module) => module.GiftCardReconciliationComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.reconcile,
      title: 'giftCards.reconciliation.title',
      breadcrumb: 'giftCards.reconciliation.title',
    },
  },
  {
    path: 'security-alerts',
    loadComponent: () =>
      import('./pages/gift-card-security-alerts/gift-card-security-alerts.component').then(
        (module) => module.GiftCardSecurityAlertsComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.securityMonitor,
      title: 'giftCards.securityAlerts.title',
      breadcrumb: 'giftCards.securityAlerts.title',
    },
  },
];
