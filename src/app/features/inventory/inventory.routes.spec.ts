import { permissionGuard } from '@core/guards/permission.guard';
import { INVENTORY_PERMISSIONS } from './inventory.permissions';
import { inventoryRoutes } from './inventory.routes';

describe('inventoryRoutes', () => {
  /**
   * The admin route file declares exactly one GET endpoint
   * (`GET /inventory/balances`) — no show, no `:id` child route.
   */
  it('declares the list route only — no detail route exists', () => {
    expect(inventoryRoutes.map((route) => route.path)).toEqual(['']);
  });

  it('guards the route with permissionGuard and the single inventory key', () => {
    inventoryRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(INVENTORY_PERMISSIONS.show);
    });
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    inventoryRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on the route', () => {
    inventoryRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives the permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(INVENTORY_PERMISSIONS);
    inventoryRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
