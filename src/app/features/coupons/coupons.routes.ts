import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { createCrudRoutes } from '@shared/utils/crud-routes';
import { COUPON_PERMISSIONS } from './coupons.permissions';

const loadRedemptions = () =>
  import('./pages/coupon-redemptions/coupon-redemptions.component').then(
    (module) => module.CouponRedemptionsComponent,
  );

/**
 * Four standard CRUD routes + a separately guarded redemption history route.
 * `redemptions` must precede nothing (no `:id`-shaped conflict: `:id` is a
 * sibling, not a prefix), but declaring it after the spread matches the
 * "extra literal routes appended" convention.
 */
export const couponsRoutes: Routes = [
  ...createCrudRoutes({
    namespace: 'coupons',
    permissions: COUPON_PERMISSIONS,
    loaders: {
      list: () =>
        import('./pages/coupon-list/coupon-list.component').then(
          (module) => module.CouponListComponent,
        ),
      form: () =>
        import('./pages/coupon-form/coupon-form.component').then(
          (module) => module.CouponFormComponent,
        ),
      detail: () =>
        import('./pages/coupon-detail/coupon-detail.component').then(
          (module) => module.CouponDetailComponent,
        ),
    },
  }),
  {
    path: ':id/redemptions',
    loadComponent: loadRedemptions,
    canMatch: [permissionGuard],
    data: {
      permission: COUPON_PERMISSIONS.redemptionsShow,
      title: 'coupons.redemptions.title',
      breadcrumb: 'coupons.redemptions.title',
    },
  },
];
