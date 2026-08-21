import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TENANT_BRANCH_PERMISSIONS } from './tenant-branches.permissions';
import { tenantBranchesRoutes } from './tenant-branches.routes';

describe('tenantBranchesRoutes', () => {
  it('declares exactly the four CRUD routes — no toggle route (R-105)', () => {
    expect(tenantBranchesRoutes.map((route) => route.path)).toEqual([
      '',
      'new',
      ':id',
      ':id/edit',
    ]);
  });

  it('guards every route with permissionGuard and the correct tenant-branches permission', () => {
    expectRouteGuard('', TENANT_BRANCH_PERMISSIONS.show);
    expectRouteGuard('new', TENANT_BRANCH_PERMISSIONS.create);
    expectRouteGuard(':id', TENANT_BRANCH_PERMISSIONS.show);
    expectRouteGuard(':id/edit', TENANT_BRANCH_PERMISSIONS.update);
  });

  it('guards both form routes against navigating away with unsaved changes', () => {
    expect(routeByPath('new').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath(':id/edit').canDeactivate).toEqual([unsavedChangesGuard]);
    expect(routeByPath('').canDeactivate).toBeUndefined();
    expect(routeByPath(':id').canDeactivate).toBeUndefined();
  });

  it('derives every route permission from the feature allowlist, never a hand-written key', () => {
    const declared = Object.values(TENANT_BRANCH_PERMISSIONS);
    tenantBranchesRoutes.forEach((route) => {
      const permission = route.data?.['permission'];
      expect(declared).toContain(permission);
    });
  });
});

function routeByPath(path: string) {
  const route = tenantBranchesRoutes.find((candidate) => candidate.path === path);
  if (!route) {
    throw new Error(`Missing tenant-branches route: ${path}`);
  }
  return route;
}

function expectRouteGuard(path: string, permission: string): void {
  const route = routeByPath(path);
  expect(route.canMatch).toEqual([permissionGuard]);
  expect(route.data?.['permission']).toBe(permission);
}
