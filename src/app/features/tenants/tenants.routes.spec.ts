import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TENANT_PERMISSIONS } from './tenants.permissions';
import { tenantsRoutes } from './tenants.routes';

describe('tenantsRoutes', () => {
  it('declares exactly the four CRUD routes — no working-hours or owners route (D-001)', () => {
    expect(tenantsRoutes.map((route) => route.path)).toEqual(['', 'new', ':id', ':id/edit']);
  });

  it('guards every route with permissionGuard and the correct tenants permission', () => {
    expectRouteGuard('', TENANT_PERMISSIONS.show);
    expectRouteGuard('new', TENANT_PERMISSIONS.create);
    expectRouteGuard(':id', TENANT_PERMISSIONS.show);
    expectRouteGuard(':id/edit', TENANT_PERMISSIONS.update);
  });

  it('guards both form routes against navigating away with unsaved changes', () => {
    expect(routeByPath('new').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/edit').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath('').canDeactivate).toBeUndefined();
    expect(routeByPath(':id').canDeactivate).toBeUndefined();
  });

  it('derives every route permission from the feature allowlist, never a hand-written key', () => {
    // FR-067: the allowlist deliberately omits tenants.act-as and
    // tenants.cross-tenant, so no route can reference them either.
    const declared = Object.values(TENANT_PERMISSIONS);
    expect(declared).not.toContain('tenants.act-as');
    expect(declared).not.toContain('tenants.cross-tenant');
    tenantsRoutes.forEach((route) => {
      const permission = route.data?.['permission'];
      expect(declared).toContain(permission);
    });
  });
});

function routeByPath(path: string) {
  const route = tenantsRoutes.find((candidate) => candidate.path === path);
  if (!route) {
    throw new Error(`Missing tenants route: ${path}`);
  }
  return route;
}

function expectRouteGuard(path: string, permission: string): void {
  const route = routeByPath(path);
  expect(route.canMatch).toEqual([permissionGuard]);
  expect(route.data?.['permission']).toBe(permission);
}
