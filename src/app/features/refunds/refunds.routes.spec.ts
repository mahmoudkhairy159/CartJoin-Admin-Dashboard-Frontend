import { permissionGuard } from '@core/guards/permission.guard';
import { REFUND_PERMISSIONS } from './refunds.permissions';
import { refundsRoutes } from './refunds.routes';

describe('refundsRoutes', () => {
  /**
   * The admin route file declares exactly two GET endpoints, so the standard
   * four-route CRUD shape collapses to two. Settle/withdraw are tenant-guard
   * endpoints and the admin ACL carries only `refunds.show`.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(refundsRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single refunds key', () => {
    refundsRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(REFUND_PERMISSIONS.show);
    });
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    refundsRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    refundsRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(REFUND_PERMISSIONS);
    refundsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
