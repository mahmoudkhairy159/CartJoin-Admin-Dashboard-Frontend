import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { VENDOR_PERMISSIONS } from './vendors.permissions';
import { vendorsRoutes } from './vendors.routes';

describe('vendorsRoutes', () => {
  it('declares exactly the four CRUD routes', () => {
    expect(vendorsRoutes.map((route) => route.path)).toEqual(['', 'new', ':id', ':id/edit']);
  });

  it('guards every route with permissionGuard and the correct vendors permission', () => {
    expectRouteGuard('', VENDOR_PERMISSIONS.show);
    expectRouteGuard('new', VENDOR_PERMISSIONS.create);
    expectRouteGuard(':id', VENDOR_PERMISSIONS.show);
    expectRouteGuard(':id/edit', VENDOR_PERMISSIONS.update);
  });

  it('guards both form routes against navigating away with unsaved changes', () => {
    expect(routeByPath('new').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/edit').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath('').canDeactivate).toBeUndefined();
    expect(routeByPath(':id').canDeactivate).toBeUndefined();
  });

  it('carries a title and breadcrumb key on every route', () => {
    vendorsRoutes.forEach((route) => {
      expect(route.data?.['title']).toMatch(/^vendors\./);
      expect(route.data?.['breadcrumb']).toMatch(/^vendors\./);
    });
  });

  it('derives every route permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(VENDOR_PERMISSIONS);
    // Real ACL keys that back no route — the allowlist is how they stay out.
    expect(declared).not.toContain('vendors.act-as');
    expect(declared).not.toContain('vendors.cross-vendor');
    vendorsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});

function routeByPath(path: string) {
  const route = vendorsRoutes.find((candidate) => candidate.path === path);
  if (!route) {
    throw new Error(`Missing vendors route: ${path}`);
  }
  return route;
}

function expectRouteGuard(path: string, permission: string): void {
  const route = routeByPath(path);
  expect(route.canMatch).toEqual([permissionGuard]);
  expect(route.data?.['permission']).toBe(permission);
}
