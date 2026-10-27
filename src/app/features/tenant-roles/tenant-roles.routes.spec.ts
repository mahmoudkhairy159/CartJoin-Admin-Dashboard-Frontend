import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TENANT_ROLE_PERMISSIONS } from './tenant-roles.permissions';
import { tenantRolesRoutes } from './tenant-roles.routes';

describe('tenantRolesRoutes', () => {
  it('guards every route and both forms with unsaved changes', () => {
    const expected = {
      '': TENANT_ROLE_PERMISSIONS.show,
      new: TENANT_ROLE_PERMISSIONS.create,
      ':id': TENANT_ROLE_PERMISSIONS.show,
      ':id/edit': TENANT_ROLE_PERMISSIONS.update,
    } as const;
    for (const [path, permission] of Object.entries(expected)) {
      const route = tenantRolesRoutes.find((item) => item.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
    expect(tenantRolesRoutes.find((item) => item.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(tenantRolesRoutes.find((item) => item.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });
});
