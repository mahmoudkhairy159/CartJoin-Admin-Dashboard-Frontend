import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { PERMISSION_KEYS } from '@core/authorization/permission-keys';
import { SUPPORT_TICKET_PERMISSIONS } from './support-tickets.permissions';
import { supportTicketsRoutes } from './support-tickets.routes';

describe('supportTicketsRoutes', () => {
  /**
   * No create and no `:id/edit`: the admin route file declares neither, and the
   * moderation form lives inline on the detail screen.
   */
  it('declares list and detail only', () => {
    expect(supportTicketsRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and support-tickets.show', () => {
    supportTicketsRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(SUPPORT_TICKET_PERMISSIONS.show);
    });
  });

  /**
   * The one deliberate deviation from the plan's route shape: the form is
   * inline, so the guard attaches to the detail route itself.
   */
  it('attaches unsavedChangesGuard to the detail route, and only there', () => {
    expect(supportTicketsRoutes[0]?.canDeactivate).toBeUndefined();
    expect(supportTicketsRoutes[1]?.canDeactivate).toEqual([unsavedChangesGuard]);
  });

  it('carries a title and breadcrumb on every route', () => {
    supportTicketsRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('uses generated permission keys only', () => {
    const generated: readonly string[] = PERMISSION_KEYS;
    Object.values(SUPPORT_TICKET_PERMISSIONS).forEach((key) => {
      expect(generated).toContain(key);
    });
    expect(Object.values(SUPPORT_TICKET_PERMISSIONS)).toEqual([
      'support-tickets.show',
      'support-tickets.update',
      'support-tickets.reply',
      'support-tickets.assign',
      'support-tickets.transition',
      'support-tickets.escalate',
      'support-tickets.export',
    ]);
  });
});
