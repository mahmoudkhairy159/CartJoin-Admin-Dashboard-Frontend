import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { FAQ_PERMISSIONS } from './faqs.permissions';
import { faqsRoutes } from './faqs.routes';

describe('faqsRoutes', () => {
  it('declares the standard four CRUD routes', () => {
    expect(faqsRoutes.map((route) => route.path)).toEqual(['', 'new', ':id', ':id/edit']);
  });

  it('guards every route with permissionGuard and the FAQ allowlist', () => {
    const expected = {
      '': FAQ_PERMISSIONS.show,
      new: FAQ_PERMISSIONS.create,
      ':id': FAQ_PERMISSIONS.show,
      ':id/edit': FAQ_PERMISSIONS.update,
    } as const;

    for (const [path, permission] of Object.entries(expected)) {
      const route = faqsRoutes.find((candidate) => candidate.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
  });

  it('protects both form routes with unsavedChangesGuard', () => {
    expect(faqsRoutes.find((route) => route.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(faqsRoutes.find((route) => route.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });
});
