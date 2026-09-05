import { permissionGuard } from '@core/guards/permission.guard';
import { USER_GROUP_PERMISSIONS } from './user-groups.permissions';
import { userGroupsRoutes } from './user-groups.routes';

describe('userGroupsRoutes', () => {
  /**
   * The admin route file declares exactly two GET endpoints, so the standard
   * four-route CRUD shape collapses to two. A `new`/`:id/edit` route would
   * point at endpoints and ACL keys that do not exist.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(userGroupsRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single user_groups key', () => {
    userGroupsRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(USER_GROUP_PERMISSIONS.show);
    });
  });

  /** Snake_case resource, straight from the generated union — never "fixed". */
  it('uses the snake_case resource key the backend ACL declares', () => {
    expect(USER_GROUP_PERMISSIONS.show).toBe('user_groups.show');
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    userGroupsRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    userGroupsRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(USER_GROUP_PERMISSIONS);
    userGroupsRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
