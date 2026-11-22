import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REVIEW_PERMISSIONS } from './reviews.permissions';

/**
 * The list and detail require review read access. The platform hide and
 * restore actions use the separate `reviews.reject` permission.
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
