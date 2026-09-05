import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { PRICE_LIST_PERMISSIONS } from './price-lists.permissions';

/**
 * Two routes, mirroring the two admin endpoints in
 * `Modules/PriceList/routes/admin-api.php`.
 *
 * `createCrudRoutes` is deliberately **not** used: it emits `new` and
 * `:id/edit` routes and demands `create`/`update` permission keys, and this
 * surface has neither. `config/acl.php` declares exactly one key for this
 * resource — `price_lists.show` — and every write lives on the tenant guard.
 *
 * No `canDeactivate` either: there is no form on this feature to guard.
 */
export const priceListsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/price-list-list/price-list-list.component').then(
        (module) => module.PriceListListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PRICE_LIST_PERMISSIONS.show,
      title: 'priceLists.list.title',
      breadcrumb: 'priceLists.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/price-list-detail/price-list-detail.component').then(
        (module) => module.PriceListDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PRICE_LIST_PERMISSIONS.show,
      title: 'priceLists.detail.title',
      breadcrumb: 'priceLists.detail.title',
    },
  },
];
