import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { CATEGORY_PERMISSIONS } from './categories.permissions';
import { categoriesRoutes } from './categories.routes';

describe('categoriesRoutes', () => {
  it('declares the tree route before the standard four CRUD routes', () => {
    expect(categoriesRoutes.map((route) => route.path)).toEqual([
      'tree',
      '',
      'new',
      ':id',
      ':id/edit',
    ]);
  });

  it('guards every route with permissionGuard and the category allowlist', () => {
    const expected = {
      tree: CATEGORY_PERMISSIONS.show,
      '': CATEGORY_PERMISSIONS.show,
      new: CATEGORY_PERMISSIONS.create,
      ':id': CATEGORY_PERMISSIONS.show,
      ':id/edit': CATEGORY_PERMISSIONS.update,
    } as const;

    for (const [path, permission] of Object.entries(expected)) {
      const route = categoriesRoutes.find((candidate) => candidate.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
  });

  it('protects both form routes with unsavedChangesGuard', () => {
    expect(categoriesRoutes.find((route) => route.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(categoriesRoutes.find((route) => route.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });
});
