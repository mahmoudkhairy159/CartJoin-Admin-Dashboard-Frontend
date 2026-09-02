import { permissionGuard } from '@core/guards/permission.guard';
import { ORDER_PERMISSIONS } from './orders.permissions';
import { ordersRoutes } from './orders.routes';

describe('ordersRoutes', () => {
  /**
   * The admin route file declares exactly two GET endpoints, so the standard
   * four-route CRUD shape collapses to two. A `new`/`:id/edit` route here would
   * point at endpoints and ACL keys that do not exist.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(ordersRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single orders key', () => {
    ordersRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(ORDER_PERMISSIONS.show);
    });
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    ordersRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    ordersRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(ORDER_PERMISSIONS);
    ordersRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
