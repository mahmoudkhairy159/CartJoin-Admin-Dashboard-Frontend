import { permissionGuard } from '@core/guards/permission.guard';
import { WALLET_PERMISSIONS } from './wallet.permissions';
import { walletRoutes } from './wallet.routes';

describe('walletRoutes', () => {
  const lazyRoutes = walletRoutes.filter((route) => route.loadComponent);

  /**
   * Three screens for five endpoints: the two writes are dialogs opened from
   * the queue and the case detail, not routes of their own. No `new`/`:id/edit`
   * — there is no create or update endpoint on this surface.
   */
  it('declares the redirect plus exactly three screens', () => {
    expect(walletRoutes.map((route) => route.path)).toEqual([
      '',
      'overview',
      'reconciliation-cases',
      'reconciliation-cases/:caseId',
    ]);
  });

  it('lands on the overview by default', () => {
    const [redirect] = walletRoutes;
    expect(redirect?.redirectTo).toBe('overview');
    expect(redirect?.pathMatch).toBe('full');
    expect(redirect?.loadComponent).toBeUndefined();
  });

  /**
   * The backend declares `permission:` **per route**, not on the group, so the
   * overview and the reconciliation area are independent grants. Collapsing
   * them into one parent gate would hide the overview from an operator who
   * holds only the reconciliation key, and vice versa.
   */
  it('gates the overview on wallet.overview.show and the case routes on wallet.reconciliation.show', () => {
    const byPath = new Map(walletRoutes.map((route) => [route.path, route]));

    expect(byPath.get('overview')?.data?.['permission']).toBe(WALLET_PERMISSIONS.overview);
    expect(byPath.get('reconciliation-cases')?.data?.['permission']).toBe(
      WALLET_PERMISSIONS.reconciliation,
    );
    expect(byPath.get('reconciliation-cases/:caseId')?.data?.['permission']).toBe(
      WALLET_PERMISSIONS.reconciliation,
    );
  });

  it('guards every screen with permissionGuard', () => {
    lazyRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
    });
  });

  /**
   * `whereUuid('case')`: the id is a UUID, never the numeric id
   * `numericRouteId()` parses. The param is named `:caseId` rather than `:id`
   * so nothing in the codebase can mistake it for one.
   */
  it('names the case param :caseId, never :id', () => {
    const paths = walletRoutes.map((route) => route.path ?? '');
    expect(paths).toContain('reconciliation-cases/:caseId');
    expect(paths.some((path) => path.includes(':id'))).toBe(false);
  });

  it('declares no unsaved-changes guard — the only form is a dialog', () => {
    walletRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every screen', () => {
    lazyRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(WALLET_PERMISSIONS);
    lazyRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });

  it('never gates a screen on a compliance-write key', () => {
    lazyRoutes.forEach((route) => {
      expect(route.data?.['permission']).not.toBe(WALLET_PERMISSIONS.freeze);
      expect(route.data?.['permission']).not.toBe(WALLET_PERMISSIONS.unfreeze);
    });
  });

  // Compiling three lazy screens on a cold module graph exceeds the 5s default.
  it('lazy-loads each screen', async () => {
    for (const route of lazyRoutes) {
      const loaded = await (route.loadComponent as () => Promise<unknown>)();
      expect(loaded).toBeTruthy();
    }
  }, 30_000);
});
