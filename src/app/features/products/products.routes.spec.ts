import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { PRODUCT_PERMISSIONS } from './products.permissions';
import { productsRoutes } from './products.routes';

describe('productsRoutes', () => {
  it('declares the standard four CRUD routes', () => {
    expect(productsRoutes.map((route) => route.path)).toEqual(['', 'new', ':id', ':id/edit']);
  });

  it('guards every route with permissionGuard and the three-segment product keys', () => {
    const expected = {
      '': PRODUCT_PERMISSIONS.show,
      new: PRODUCT_PERMISSIONS.create,
      ':id': PRODUCT_PERMISSIONS.show,
      ':id/edit': PRODUCT_PERMISSIONS.update,
    } as const;

    for (const [path, permission] of Object.entries(expected)) {
      const route = productsRoutes.find((candidate) => candidate.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
  });

  it('protects both form routes with unsavedChangesGuard', () => {
    expect(productsRoutes.find((route) => route.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(productsRoutes.find((route) => route.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });
});
