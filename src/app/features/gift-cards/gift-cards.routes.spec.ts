import { permissionGuard } from '@core/guards/permission.guard';
import { GIFT_CARD_PERMISSIONS } from './gift-cards.permissions';
import { giftCardsRoutes } from './gift-cards.routes';

describe('giftCardsRoutes', () => {
  const guarded = () => giftCardsRoutes.filter((route) => route.redirectTo === undefined);

  it('declares one screen per endpoint, plus a redirect to the overview', () => {
    expect(giftCardsRoutes.map((route) => route.path)).toEqual([
      '',
      'overview',
      'reconciliation',
      'security-alerts',
    ]);
    expect(giftCardsRoutes[0]?.redirectTo).toBe('overview');
  });

  /**
   * The three ACL keys are granted independently — an operator may hold
   * `gift-cards.show` without `gift-cards.reconcile` — so each route carries its
   * own key rather than a single shared `show`.
   */
  it('gates each screen on its own permission key', () => {
    const byPath = new Map(guarded().map((route) => [route.path, route.data?.['permission']]));

    expect(byPath.get('overview')).toBe(GIFT_CARD_PERMISSIONS.show);
    expect(byPath.get('reconciliation')).toBe(GIFT_CARD_PERMISSIONS.reconcile);
    expect(byPath.get('security-alerts')).toBe(GIFT_CARD_PERMISSIONS.securityMonitor);
    expect(new Set(byPath.values()).size).toBe(3);
  });

  it('guards every screen with permissionGuard', () => {
    guarded().forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
    });
  });

  it('carries a title and breadcrumb on every screen', () => {
    guarded().forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('declares no unsaved-changes guard — this feature is read-only', () => {
    giftCardsRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('derives every permission from the generated allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(GIFT_CARD_PERMISSIONS);
    guarded().forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });
});
