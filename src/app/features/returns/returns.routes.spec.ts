import { permissionGuard } from '@core/guards/permission.guard';
import { RETURN_PERMISSIONS } from './returns.permissions';
import { returnsRoutes } from './returns.routes';

describe('returnsRoutes', () => {
  /**
   * The admin route file declares exactly two GET endpoints, so the standard
   * four-route CRUD shape collapses to two. Approve/reject/receive/restock/
   * refund are tenant-guard endpoints and the admin ACL carries only
   * `returns.show`.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(returnsRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single returns key', () => {
    returnsRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(RETURN_PERMISSIONS.show);
    });
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    returnsRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    returnsRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(RETURN_PERMISSIONS);
    returnsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
