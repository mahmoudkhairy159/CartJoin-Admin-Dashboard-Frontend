import { permissionGuard } from '@core/guards/permission.guard';
import { loyaltyReconciliationLeaveGuard } from './guards/reconciliation-leave.guard';
import { LOYALTY_PERMISSIONS } from './loyalty.permissions';
import { loyaltyRoutes } from './loyalty.routes';

describe('loyaltyRoutes', () => {
  /**
   * `Modules/Loyalty/routes/admin-api.php:37-43` declares three sibling GETs
   * and nothing else. There is no list → detail → form progression, so the
   * standard four-route CRUD shape does not apply at all.
   */
  it('declares the three sibling screens and nothing else', () => {
    expect(loyaltyRoutes.map((route) => route.path)).toEqual([
      'overview',
      'reconciliation',
      'risk-alerts',
    ]);
  });

  /**
   * A risk alert has no show endpoint (`admin-api.php` has no `{id}` route on
   * this module), so a detail route would have nothing to fetch. The queue's
   * "detail" is an expand-in-place panel rendered from the loaded row.
   */
  it('declares no :id, new or edit route — this surface has no show and no writes', () => {
    const paths = loyaltyRoutes.map((route) => route.path);
    expect(paths.some((path) => path?.includes(':'))).toBe(false);
    expect(paths).not.toContain('new');
    expect(loyaltyRoutes.some((route) => route.children?.length)).toBe(false);
  });

  it('guards every route with permissionGuard', () => {
    loyaltyRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
    });
  });

  /**
   * The three ACL keys are **independent** (`config/acl.php:10-12`, applied
   * inline per route). An operator may hold one and not the others, so each
   * route must carry its own key — a copy-paste of one onto another would
   * hide a screen the backend would have allowed, or show one it would 403.
   */
  it('gates each screen on its own ACL key, none implying another', () => {
    const byPath = new Map(loyaltyRoutes.map((route) => [route.path, route.data?.['permission']]));

    expect(byPath.get('overview')).toBe(LOYALTY_PERMISSIONS.overview);
    expect(byPath.get('reconciliation')).toBe(LOYALTY_PERMISSIONS.reconcile);
    expect(byPath.get('risk-alerts')).toBe(LOYALTY_PERMISSIONS.riskMonitor);
    expect(new Set(byPath.values()).size).toBe(3);
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(LOYALTY_PERMISSIONS);
    loyaltyRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });

  /**
   * Constraint 4: the reconciliation run keeps writing server-side after the
   * component is destroyed and its report exists only in memory. That is the
   * one screen worth warning about on the way out — and the warning is the
   * loyalty-specific guard, not the shared "discard unsaved changes?" copy,
   * because nothing here is unsaved.
   */
  it('warns on leaving the reconciliation screen only', () => {
    const byPath = new Map(loyaltyRoutes.map((route) => [route.path, route]));

    expect(byPath.get('reconciliation')!.canDeactivate).toEqual([loyaltyReconciliationLeaveGuard]);
    expect(byPath.get('overview')!.canDeactivate).toBeUndefined();
    expect(byPath.get('risk-alerts')!.canDeactivate).toBeUndefined();
  });

  it('carries a title and breadcrumb on every route', () => {
    loyaltyRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('lazy-loads every page component', () => {
    loyaltyRoutes.forEach((route) => {
      expect(typeof route.loadComponent).toBe('function');
      expect(route.component).toBeUndefined();
    });
  });

  /**
   * A resolver on `reconciliation` would fire the side-effecting GET during
   * route activation — the single thing Constraint 4 forbids. Asserted at the
   * route table so it cannot be reintroduced as "just prefetching the data".
   */
  it('declares no resolver anywhere, so no route activation can fire a request', () => {
    loyaltyRoutes.forEach((route) => {
      expect(route.resolve).toBeUndefined();
      expect(route.canActivate).toBeUndefined();
    });
  });
});
