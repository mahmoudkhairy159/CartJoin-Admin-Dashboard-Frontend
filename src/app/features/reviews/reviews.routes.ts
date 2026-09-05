import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REVIEW_PERMISSIONS } from './reviews.permissions';

/**
 * Two routes, matching the two GET endpoints
 * (`Modules/Review/routes/admin-api.php:18-19`). There is **no** form route:
 * the module publishes no POST and no PUT on the admin guard, so a `new`/`edit`
 * path would resolve to a page with nothing to submit.
 *
 * Both are gated on `reviews.show`. The hide action lives inside these screens
 * and carries its own `reviews.reject` gate (`*appHasPermission`); it is not a
 * route, so it gets no route-level guard.
 */
export const reviewsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/review-list/review-list.component').then(
        (module) => module.ReviewListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.list.title',
      breadcrumb: 'reviews.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/review-detail/review-detail.component').then(
        (module) => module.ReviewDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.detail.title',
      breadcrumb: 'reviews.detail.title',
    },
  },
];
