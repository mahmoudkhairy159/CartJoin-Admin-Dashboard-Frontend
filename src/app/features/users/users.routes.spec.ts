import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { USERS_PERMISSIONS } from './users.permissions';
import { usersRoutes } from './users.routes';

describe('usersRoutes', () => {
  it('guards every route and both forms with unsaved changes', () => {
    const expected = {
      '': USERS_PERMISSIONS.show,
      new: USERS_PERMISSIONS.create,
      ':id': USERS_PERMISSIONS.show,
      ':id/edit': USERS_PERMISSIONS.update,
    } as const;
    for (const [path, permission] of Object.entries(expected)) {
      const route = usersRoutes.find((item) => item.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
    expect(usersRoutes.find((item) => item.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(usersRoutes.find((item) => item.path === ':id/edit')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
  });

  it('derives titles and breadcrumbs from the users namespace', () => {
    const expected = {
      '': { title: 'users.list.title', breadcrumb: 'users.title' },
      new: { title: 'users.form.createTitle', breadcrumb: 'users.form.createTitle' },
      ':id': { title: 'users.detail.title', breadcrumb: 'users.detail.title' },
      ':id/edit': { title: 'users.form.editTitle', breadcrumb: 'users.form.editTitle' },
    } as const;
    for (const [path, data] of Object.entries(expected)) {
      const route = usersRoutes.find((item) => item.path === path)!;
      expect(route.data?.['title']).toBe(data.title);
      expect(route.data?.['breadcrumb']).toBe(data.breadcrumb);
    }
  });
});
