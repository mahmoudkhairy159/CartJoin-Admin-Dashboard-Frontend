import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { WALLET_PERMISSIONS } from './wallet.permissions';

/**
 * Three screens for five endpoints — the two writes are dialogs opened from the
 * queue and the case detail, not routes of their own.
 *
 * `createCrudRoutes` is deliberately not used: there is no create or edit
 * screen, ids are **UUIDs** rather than the numeric ids the CRUD route builder
 * assumes, and the two areas carry **different permissions**. That last point
 * is the important one — the backend declares `permission:` per route rather
 * than on the group, so `wallet.overview.show` and `wallet.reconciliation.show`
 * are independent grants and each route is gated on its own key. A single
 * parent guard would hide the overview from an operator who only holds the
 * reconciliation grant, and vice versa.
 *
 * `:caseId` (not `:id`) so nothing in the codebase can mistake it for the
 * numeric id `numericRouteId()` parses.
 */
export const walletRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'overview',
  },
  {
    path: 'overview',
    loadComponent: () =>
      import('./pages/wallet-overview/wallet-overview.component').then(
        (module) => module.WalletOverviewComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.overview,
      title: 'wallet.overview.title',
      breadcrumb: 'wallet.overview.title',
    },
  },
  {
    path: 'reconciliation-cases',
    loadComponent: () =>
      import('./pages/wallet-case-list/wallet-case-list.component').then(
        (module) => module.WalletCaseListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.reconciliation,
      title: 'wallet.cases.title',
      breadcrumb: 'wallet.cases.title',
    },
  },
  {
    path: 'reconciliation-cases/:caseId',
    loadComponent: () =>
      import('./pages/wallet-case-detail/wallet-case-detail.component').then(
        (module) => module.WalletCaseDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.reconciliation,
      title: 'wallet.cases.detail.title',
      breadcrumb: 'wallet.cases.detail.title',
    },
  },
];
