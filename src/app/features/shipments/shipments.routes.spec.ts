import { permissionGuard } from '@core/guards/permission.guard';
import { SHIPMENT_PERMISSIONS } from './shipments.permissions';
import { shipmentsRoutes } from './shipments.routes';

describe('shipmentsRoutes', () => {
  /**
   * The admin route file declares exactly two GET endpoints, so the standard
   * four-route CRUD shape collapses to two. Create/update/append-event are
   * tenant/vendor-guard endpoints and the admin ACL carries only
   * `shipments.show`.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(shipmentsRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single shipments key', () => {
    shipmentsRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(SHIPMENT_PERMISSIONS.show);
    });
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    shipmentsRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    shipmentsRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(SHIPMENT_PERMISSIONS);
    shipmentsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
