import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { COMMISSION_PERMISSIONS } from './commissions.permissions';
import { commissionAdjustmentRoutes, commissionRoutes } from './commissions.routes';

describe('commissionRoutes', () => {
  it('declares one screen per read endpoint and nothing more', () => {
    expect(commissionRoutes.map((route) => route.path)).toEqual(['', 'reports', ':id']);
  });

  /**
   * The backend orders its routes the same way and additionally constrains the
   * wildcard with `->whereNumber('commission')`. Angular has no such constraint,
   * so this ordering is the only thing stopping `/commissions/reports` from
   * matching the detail route with `id = 'reports'`.
   */
  it('registers reports before the :id wildcard', () => {
    const paths = commissionRoutes.map((route) => route.path);
    expect(paths.indexOf('reports')).toBeLessThan(paths.indexOf(':id'));
  });

  /** `commission.report` is granted independently of `commission.show`. */
  it('gates the ledger and detail on show, and reports on report', () => {
    const byPath = new Map(
      commissionRoutes.map((route) => [route.path, route.data?.['permission']]),
    );

    expect(byPath.get('')).toBe(COMMISSION_PERMISSIONS.show);
    expect(byPath.get(':id')).toBe(COMMISSION_PERMISSIONS.show);
    expect(byPath.get('reports')).toBe(COMMISSION_PERMISSIONS.report);
  });

  it('guards every screen with permissionGuard', () => {
    commissionRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
    });
  });

  it('carries a title and breadcrumb on every screen', () => {
    commissionRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  /**
   * `OrderItemCommission` rows are written by the capture pipeline and are
   * immutable — the API exposes no admin write for commissions at all, so there
   * is no `new`, no `:id/edit` and no unsaved-changes guard on this array.
   */
  it('declares no create or edit screen and no unsaved-changes guard', () => {
    expect(commissionRoutes.some((route) => route.path === 'new')).toBe(false);
    expect(commissionRoutes.some((route) => route.path === ':id/edit')).toBe(false);
    commissionRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('lazy-loads every screen', () => {
    commissionRoutes.forEach((route) => {
      expect(typeof route.loadComponent).toBe('function');
      expect(route.component).toBeUndefined();
    });
  });
});

describe('commissionAdjustmentRoutes', () => {
  /** Read + append only: `index` and `store`, so no `:id` and no `:id/edit`. */
  it('declares the ledger and the create form only', () => {
    expect(commissionAdjustmentRoutes.map((route) => route.path)).toEqual(['', 'new']);
  });

  it('gates the ledger on show and the create form on adjust', () => {
    const byPath = new Map(
      commissionAdjustmentRoutes.map((route) => [route.path, route.data?.['permission']]),
    );

    expect(byPath.get('')).toBe(COMMISSION_PERMISSIONS.show);
    expect(byPath.get('new')).toBe(COMMISSION_PERMISSIONS.adjust);
  });

  it('guards every screen with permissionGuard', () => {
    commissionAdjustmentRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
    });
  });

  /**
   * Constraint 11: the write is not idempotent and there is no correction path,
   * so abandoning a half-typed adjustment must be deliberate.
   */
  it('guards only the create form against unsaved changes', () => {
    const ledger = commissionAdjustmentRoutes.find((route) => route.path === '');
    const form = commissionAdjustmentRoutes.find((route) => route.path === 'new');

    expect(ledger?.canDeactivate).toBeUndefined();
    expect(form?.canDeactivate).toEqual([unsavedChangesGuard]);
  });

  it('carries a title and breadcrumb on every screen', () => {
    commissionAdjustmentRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('lazy-loads every screen', () => {
    commissionAdjustmentRoutes.forEach((route) => {
      expect(typeof route.loadComponent).toBe('function');
      expect(route.component).toBeUndefined();
    });
  });
});

/**
 * CLAUDE.md hard rule 7/8: permission keys are generated, opaque strings — never
 * hand-written and never parsed. `commission-rules.show` is an orphan ACL key
 * (Constraint 3) and must gate nothing on this surface.
 */
describe('commission permission keys', () => {
  const allRoutes = [...commissionRoutes, ...commissionAdjustmentRoutes];

  it('derives every route permission from the generated allowlist', () => {
    const declared: string[] = Object.values(COMMISSION_PERMISSIONS);
    allRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });

  it('declares exactly the three keys the controllers enforce', () => {
    expect(Object.values(COMMISSION_PERMISSIONS)).toEqual([
      'commission.show',
      'commission.report',
      'commission.adjust',
    ]);
  });

  it('never gates anything on the orphan commission-rules.show key', () => {
    const declared: string[] = Object.values(COMMISSION_PERMISSIONS);
    expect(declared).not.toContain('commission-rules.show');
    allRoutes.forEach((route) => {
      expect(route.data?.['permission']).not.toBe('commission-rules.show');
    });
  });
});
