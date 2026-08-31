import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { BRAND_PERMISSIONS } from './brands.permissions';
import { brandsRoutes } from './brands.routes';

describe('brandsRoutes', () => {
  it('declares the standard four CRUD routes', () => {
    expect(brandsRoutes.map((route) => route.path)).toEqual(['', 'new', ':id', ':id/edit']);
  });

  it('guards every route with permissionGuard and the brand allowlist', () => {
    const expected = {
      '': BRAND_PERMISSIONS.show,
      new: BRAND_PERMISSIONS.create,
      ':id': BRAND_PERMISSIONS.show,
      ':id/edit': BRAND_PERMISSIONS.update,
    } as const;

    for (const [path, permission] of Object.entries(expected)) {
      const route = brandsRoutes.find((candidate) => candidate.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
  });

  it('protects both form routes with unsavedChangesGuard', () => {
    expect(brandsRoutes.find((route) => route.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(brandsRoutes.find((route) => route.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });
});
