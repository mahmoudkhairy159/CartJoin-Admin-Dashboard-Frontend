import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { FAQ_CATEGORY_PERMISSIONS } from './faq-categories.permissions';
import { faqCategoryRoutes } from './faq-categories.routes';

describe('faqCategoryRoutes', () => {
  it('declares the standard four CRUD routes', () => {
    expect(faqCategoryRoutes.map((route) => route.path)).toEqual(['', 'new', ':id', ':id/edit']);
  });

  it('guards every route with permissionGuard and the FAQ category allowlist', () => {
    const expected = {
      '': FAQ_CATEGORY_PERMISSIONS.show,
      new: FAQ_CATEGORY_PERMISSIONS.create,
      ':id': FAQ_CATEGORY_PERMISSIONS.show,
      ':id/edit': FAQ_CATEGORY_PERMISSIONS.update,
    } as const;

    for (const [path, permission] of Object.entries(expected)) {
      const route = faqCategoryRoutes.find((candidate) => candidate.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
  });

  it('protects both form routes with unsavedChangesGuard', () => {
    expect(faqCategoryRoutes.find((route) => route.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(faqCategoryRoutes.find((route) => route.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });
});
