import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { VENDOR_ADMIN_PERMISSIONS } from './vendor-admins.permissions';
import { vendorAdminsRoutes } from './vendor-admins.routes';

describe('vendorAdminsRoutes', () => {
  it('declares exactly the four CRUD routes', () => {
    expect(vendorAdminsRoutes.map((route) => route.path)).toEqual(['', 'new', ':id', ':id/edit']);
  });

  it('guards every route with permissionGuard and the correct vendor-admins permission', () => {
    expectRouteGuard('', VENDOR_ADMIN_PERMISSIONS.show);
    expectRouteGuard('new', VENDOR_ADMIN_PERMISSIONS.create);
    expectRouteGuard(':id', VENDOR_ADMIN_PERMISSIONS.show);
    expectRouteGuard(':id/edit', VENDOR_ADMIN_PERMISSIONS.update);
  });

  it('guards both form routes against navigating away with unsaved changes', () => {
    expect(routeByPath('new').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/edit').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath('').canDeactivate).toBeUndefined();
    expect(routeByPath(':id').canDeactivate).toBeUndefined();
  });

  it('carries a title and breadcrumb key on every route', () => {
    vendorAdminsRoutes.forEach((route) => {
      expect(route.data?.['title']).toMatch(/^vendorAdmins\./);
      expect(route.data?.['breadcrumb']).toMatch(/^vendorAdmins\./);
    });
  });

  it('omits export/import grants, which back dispatch-only routes with no way to retrieve a job', () => {
    const declared: string[] = Object.values(VENDOR_ADMIN_PERMISSIONS);
    expect(declared).not.toContain('vendor-admins.export');
    expect(declared).not.toContain('vendor-admins.import');
    vendorAdminsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});

function routeByPath(path: string) {
  const route = vendorAdminsRoutes.find((candidate) => candidate.path === path);
  if (!route) {
    throw new Error(`Missing vendor-admins route: ${path}`);
  }
  return route;
}

function expectRouteGuard(path: string, permission: string): void {
  const route = routeByPath(path);
  expect(route.canMatch).toEqual([permissionGuard]);
  expect(route.data?.['permission']).toBe(permission);
}
