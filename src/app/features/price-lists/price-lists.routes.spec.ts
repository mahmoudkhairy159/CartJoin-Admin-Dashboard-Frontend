import { permissionGuard } from '@core/guards/permission.guard';
import { PRICE_LIST_PERMISSIONS } from './price-lists.permissions';
import { priceListsRoutes } from './price-lists.routes';

describe('priceListsRoutes', () => {
  /**
   * The admin route file declares exactly two GET endpoints, so the standard
   * four-route CRUD shape collapses to two. A `new`/`:id/edit` route would
   * point at endpoints and ACL keys that do not exist.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(priceListsRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single price_lists key', () => {
    priceListsRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(PRICE_LIST_PERMISSIONS.show);
    });
  });

  /** Snake_case resource, straight from the generated union — never "fixed". */
  it('uses the snake_case resource key the backend ACL declares', () => {
    expect(PRICE_LIST_PERMISSIONS.show).toBe('price_lists.show');
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    priceListsRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    priceListsRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(PRICE_LIST_PERMISSIONS);
    priceListsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
