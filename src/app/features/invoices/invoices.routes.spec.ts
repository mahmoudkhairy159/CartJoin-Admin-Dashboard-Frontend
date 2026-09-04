import { permissionGuard } from '@core/guards/permission.guard';
import { INVOICE_PERMISSIONS } from './invoices.permissions';
import { invoiceSequencesRoutes, invoicesRoutes } from './invoices.routes';

describe('invoicesRoutes', () => {
  /**
   * `Modules/Invoice/routes/admin-api.php` declares exactly two invoice
   * endpoints, both GET, so the standard four-route CRUD shape collapses to
   * two. Issuance, cancellation and credit notes are tenant-guard operations.
   */
  it('declares list and detail only — no create or edit route', () => {
    expect(invoicesRoutes.map((route) => route.path)).toEqual(['', ':id']);
  });

  it('guards both routes with permissionGuard and the single invoices.show key', () => {
    invoicesRoutes.forEach((route) => {
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(INVOICE_PERMISSIONS.show);
    });
  });

  it('declares no unsaved-changes guard — this feature has no form', () => {
    invoicesRoutes.forEach((route) => {
      expect(route.canDeactivate).toBeUndefined();
    });
  });

  it('carries a title and breadcrumb on every route', () => {
    invoicesRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });

  it('derives every permission from the feature allowlist, never a hand-written key', () => {
    const declared: string[] = Object.values(INVOICE_PERMISSIONS);
    invoicesRoutes.forEach((route) => {
      expect(declared).toContain(route.data?.['permission']);
    });
  });

  it('lazy-loads both page components', () => {
    invoicesRoutes.forEach((route) => {
      expect(typeof route.loadComponent).toBe('function');
      expect(route.component).toBeUndefined();
    });
  });
});

describe('invoiceSequencesRoutes', () => {
  /**
   * The numbering-integrity report is deliberately **not** nested under
   * `/invoices`: it lives at its own backend path
   * (`GET /invoice-sequences/integrity`) and is gated on a different ACL key,
   * so nesting it would force `invoices.show` on an admin the backend would
   * have let through.
   */
  it('declares a single root route', () => {
    expect(invoiceSequencesRoutes.map((route) => route.path)).toEqual(['']);
  });

  it('gates on invoices.export — the sequence-integrity key, not invoices.show', () => {
    const route = invoiceSequencesRoutes[0]!;
    expect(route.canMatch).toEqual([permissionGuard]);
    expect(route.data?.['permission']).toBe(INVOICE_PERMISSIONS.sequenceIntegrity);
    expect(route.data?.['permission']).not.toBe(INVOICE_PERMISSIONS.show);
  });

  it('carries a title and breadcrumb', () => {
    const route = invoiceSequencesRoutes[0]!;
    expect(route.data?.['title']).toBeTruthy();
    expect(route.data?.['breadcrumb']).toBeTruthy();
  });

  it('is not reachable from the invoices route tree', () => {
    expect(invoicesRoutes.some((route) => route.children?.length)).toBe(false);
    invoicesRoutes.forEach((route) => {
      expect(route.data?.['permission']).not.toBe(INVOICE_PERMISSIONS.sequenceIntegrity);
    });
  });
});
