import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { COUPON_PERMISSIONS } from './coupons.permissions';
import { couponsRoutes } from './coupons.routes';

describe('couponsRoutes', () => {
  it('declares the four CRUD routes plus the redemption history route', () => {
    expect(couponsRoutes.map((route) => route.path)).toEqual([
      '',
      'new',
      ':id',
      ':id/edit',
      ':id/redemptions',
    ]);
  });

  it('guards every route with permissionGuard and the correct coupons permission', () => {
    expectRouteGuard('', COUPON_PERMISSIONS.show);
    expectRouteGuard('new', COUPON_PERMISSIONS.create);
    expectRouteGuard(':id', COUPON_PERMISSIONS.show);
    expectRouteGuard(':id/edit', COUPON_PERMISSIONS.update);
    // The redemption history is independently gated — NOT coupons.show.
    expectRouteGuard(':id/redemptions', COUPON_PERMISSIONS.redemptionsShow);
  });

  it('guards form routes against navigating away with unsaved changes', () => {
    expect(routeByPath('new').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/edit').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath('').canDeactivate).toBeUndefined();
    expect(routeByPath(':id').canDeactivate).toBeUndefined();
    expect(routeByPath(':id/redemptions').canDeactivate).toBeUndefined();
  });

  it('derives every route permission from the feature allowlist, never a hand-written key', () => {
    const declared = Object.values(COUPON_PERMISSIONS);
    couponsRoutes.forEach((route) => {
      const permission = route.data?.['permission'];
      expect(declared).toContain(permission);
    });
  });
});

function routeByPath(path: string) {
  const route = couponsRoutes.find((candidate) => candidate.path === path);
  if (!route) {
    throw new Error(`Missing coupons route: ${path}`);
  }
  return route;
}

function expectRouteGuard(path: string, permission: string): void {
  const route = routeByPath(path);
  expect(route.canMatch).toEqual([permissionGuard]);
  expect(route.data?.['permission']).toBe(permission);
}
