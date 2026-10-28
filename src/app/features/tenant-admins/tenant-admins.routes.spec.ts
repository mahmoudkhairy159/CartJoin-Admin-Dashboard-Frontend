import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { TENANT_ADMIN_PERMISSIONS } from './tenant-admins.permissions';
import { tenantAdminsRoutes } from './tenant-admins.routes';

describe('tenantAdminsRoutes', () => {
  it('guards every route and both forms with unsaved changes', () => {
    const expected = {
      '': TENANT_ADMIN_PERMISSIONS.show,
      new: TENANT_ADMIN_PERMISSIONS.create,
      ':id': TENANT_ADMIN_PERMISSIONS.show,
      ':id/edit': TENANT_ADMIN_PERMISSIONS.update,
    } as const;
    for (const [path, permission] of Object.entries(expected)) {
      const route = tenantAdminsRoutes.find((item) => item.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
    expect(tenantAdminsRoutes.find((item) => item.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(tenantAdminsRoutes.find((item) => item.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });
});
