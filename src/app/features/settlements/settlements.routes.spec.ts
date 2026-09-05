import { PermissionKey } from '@core/authorization/permission-keys';
import { permissionGuard } from '@core/guards/permission.guard';
import { PAYOUT_PERMISSIONS, SETTLEMENT_PERMISSIONS } from './settlements.permissions';
import { payoutsRoutes, settlementsRoutes } from './settlements.routes';

describe('settlements & payouts routes', () => {
  const allRoutes = [...settlementsRoutes, ...payoutsRoutes];

  /**
   * `Modules/SettlementPayout/routes/admin-api.php` declares no show endpoint
   * for either resource, so a `:id` route would render a page with nothing to
   * fetch. Row depth is an in-place dialog over the already-loaded row.
   */
  it('declares a list route only — no :id, no new, no edit', () => {
    expect(settlementsRoutes.map((route) => route.path)).toEqual(['']);
    expect(payoutsRoutes.map((route) => route.path)).toEqual(['']);
  });

  it('guards the settlement list with the key its controller enforces', () => {
    expect(settlementsRoutes[0]!.canMatch).toEqual([permissionGuard]);
    expect(settlementsRoutes[0]!.data?.['permission']).toBe(SETTLEMENT_PERMISSIONS.showAll);
    expect(settlementsRoutes[0]!.data?.['permission']).toBe('settlements.show-all');
  });

  /**
   * `payouts.show-all` is registered in `config/acl.php` but referenced by no
   * admin route — `Admin\PayoutController::__construct` gates `index` on
   * `permission:payouts.reconcile`. Gating the screen on the dead key would
   * hide a list the server would happily serve.
   */
  it('guards the payout list with payouts.reconcile, never the dead payouts.show-all key', () => {
    expect(payoutsRoutes[0]!.canMatch).toEqual([permissionGuard]);
    expect(payoutsRoutes[0]!.data?.['permission']).toBe(PAYOUT_PERMISSIONS.reconcile);
    expect(payoutsRoutes[0]!.data?.['permission']).toBe('payouts.reconcile');
    expect(payoutsRoutes[0]!.data?.['permission']).not.toBe('payouts.show-all');
  });

  it('carries a title and a breadcrumb on every route', () => {
    allRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  /**
   * Neither screen owns a route-level form — hold is a dialog whose own
   * lifecycle guards the typed reason — so no unsaved-changes guard applies.
   */
  it('declares no unsaved-changes guard', () => {
    allRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('lazy-loads each list component rather than eagerly importing it', () => {
    allRoutes.forEach((route) => {
      expect(typeof route.loadComponent).toBe('function');
      expect(route.component).toBeUndefined();
    });
  });

  it('derives every permission from the generated feature allowlists', () => {
    const declared: PermissionKey[] = [
      ...Object.values(SETTLEMENT_PERMISSIONS),
      ...Object.values(PAYOUT_PERMISSIONS),
    ];

    allRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });

  /** `payouts.hold` gates row actions, not navigation — it must not gate a route. */
  it('never gates a route on the write permission', () => {
    allRoutes.forEach((route) => {
      expect(route.data?.['permission']).not.toBe(PAYOUT_PERMISSIONS.hold);
    });
  });
});
