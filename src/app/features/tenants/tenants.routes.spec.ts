import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TENANT_SETTINGS_PERMISSIONS } from '@features/tenant-settings/tenant-settings.permissions';
import { TENANT_PERMISSIONS } from './tenants.permissions';
import { tenantsRoutes } from './tenants.routes';

describe('tenantsRoutes', () => {
  it('declares CRUD routes plus working-hours and owners editors', () => {
    expect(tenantsRoutes.map((route) => route.path)).toEqual([
      '',
      'new',
      ':id',
      ':id/edit',
      ':id/working-hours',
      ':id/owners',
      ':id/settings',
    ]);
  });

  it('guards every route with permissionGuard and the correct tenants permission', () => {
    expectRouteGuard('', TENANT_PERMISSIONS.show);
    expectRouteGuard('new', TENANT_PERMISSIONS.create);
    expectRouteGuard(':id', TENANT_PERMISSIONS.show);
    expectRouteGuard(':id/edit', TENANT_PERMISSIONS.update);
    expectRouteGuard(':id/working-hours', TENANT_PERMISSIONS.update);
    expectRouteGuard(':id/owners', TENANT_PERMISSIONS.update);
    expectRouteGuard(':id/settings', TENANT_SETTINGS_PERMISSIONS.show);
  });

  it('guards form and editor routes against navigating away with unsaved changes', () => {
    expect(routeByPath('new').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/edit').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/working-hours').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/owners').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/settings').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath('').canDeactivate).toBeUndefined();
    expect(routeByPath(':id').canDeactivate).toBeUndefined();
  });

  it('derives every route permission from the feature allowlist, never a hand-written key', () => {
    const declared = [...Object.values(TENANT_PERMISSIONS), TENANT_SETTINGS_PERMISSIONS.show];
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
