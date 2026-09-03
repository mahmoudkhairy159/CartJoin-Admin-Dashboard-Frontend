import { permissionGuard } from '@core/guards/permission.guard';
import { PAYMENT_PERMISSIONS } from './payments.permissions';
import { paymentsRoutes } from './payments.routes';

describe('paymentsRoutes', () => {
  /**
   * The admin route file declares exactly two GET endpoints, so the standard
   * four-route CRUD shape collapses to two. A `new`/`:id/edit` route here would
   * point at endpoints and ACL keys that do not exist.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(paymentsRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single transactions key', () => {
    paymentsRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(PAYMENT_PERMISSIONS.show);
    });
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    paymentsRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    paymentsRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(PAYMENT_PERMISSIONS);
    paymentsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
