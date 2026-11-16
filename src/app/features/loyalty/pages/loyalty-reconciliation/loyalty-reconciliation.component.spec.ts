import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { LoyaltyReconciliationQueued } from '@domain/models/loyalty.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LoyaltyReconciliationComponent } from './loyalty-reconciliation.component';

/**
 * `GET /loyalty/reconciliation` is a heavy, side-effecting write disguised as
 * a GET (loyalty.md Constraint 4): it recomputes every loyalty account in
 * scope, opens or rewrites `loyalty_risk_alerts` rows, and flips existing
 * OPEN/INVESTIGATING alerts to RESOLVED. Most of this suite exists to prove
 * the screen cannot issue it by accident.
 */
describe('LoyaltyReconciliationComponent', () => {
  let fixture: ComponentFixture<LoyaltyReconciliationComponent>;
  let api: { queueReconciliation: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;

  function tenantsApiStub() {
    return {
      listDropdown: vi.fn(() =>
        of({
          items: [{ id: 4, name: 'Acme' }],
          pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1 },
        }),
      ),
    };
  }

  interface ConfigureOptions {
    response?: Observable<LoyaltyReconciliationQueued | undefined>;
    query?: Record<string, string>;
    permissions?: readonly PermissionKey[];
  }

  function configure(options: ConfigureOptions = {}) {
    api = { queueReconciliation: vi.fn(() => options.response ?? of(runResult())) };
    dialog = { open: vi.fn() };
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });
    navigate = vi.fn(() => Promise.resolve(true));
    const queryParamMap = convertToParamMap(options.query ?? {});

    TestBed.configureTestingModule({
      imports: [LoyaltyReconciliationComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: LoyaltyApiService, useValue: api },
        { provide: TenantsApiService, useValue: tenantsApiStub() },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();

    signInWith(
      options.permissions ?? [LOYALTY_PERMISSIONS.reconcile, LOYALTY_PERMISSIONS.riskMonitor],
    );
    TestBed.inject(Router).navigate = navigate as unknown as Router['navigate'];

    fixture = TestBed.createComponent(LoyaltyReconciliationComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /** Picks a tenant the way the picker's `valueChanges` would. */
  function selectTenant(id: number | null) {
    fixture.componentInstance.tenantControl.setValue(id);
    fixture.detectChanges();
  }

  /** Opts into the platform-wide run through the acknowledgement checkbox. */
  function acknowledgeAllTenants() {
    fixture.componentInstance.chooseScope('all');
    fixture.componentInstance.toggleAllTenants(true);
    fixture.detectChanges();
  }

  it('requires fresh acknowledgement after switching the run scope', () => {
    configure({ query: { tenantId: '4' } });
    fixture.componentInstance.chooseScope('all');
    fixture.detectChanges();
    expect(fixture.componentInstance.tenantControl.value).toBeNull();
    expect(fixture.componentInstance.canRun()).toBe(false);
    expect(host().querySelector('app-entity-select')).toBeNull();
    expect(host().textContent).toContain('loyalty.reconciliation.scope.caution');
    acknowledgeAllTenants();
    expect(fixture.componentInstance.canRun()).toBe(true);
    fixture.componentInstance.chooseScope('tenant');
    fixture.detectChanges();
    expect(fixture.componentInstance.canRun()).toBe(false);
    expect(host().querySelector('app-entity-select')).not.toBeNull();
    expect(api.queueReconciliation).not.toHaveBeenCalled();
  });

  describe('route activation (Constraint 4)', () => {
    it('never fires the request on activation and lands in the idle state', () => {
      configure();

      expect(api.queueReconciliation).not.toHaveBeenCalled();
      expect(dialog.open).not.toHaveBeenCalled();
      expect(fixture.componentInstance.runStatus()).toBe('idle');
      expect(fixture.componentInstance.result()).toBeNull();
      expect(host().querySelector('[data-testid="loyalty-reconciliation-idle"]')).not.toBeNull();
      expect(host().textContent).toContain('loyalty.reconciliation.idle.title');
    });

    /**
     * A URL that auto-fired this endpoint would let a bookmark, a browser
     * prefetch or the back button mutate the database. `?tenantId=` only
     * pre-fills the picker.
     */
    it('restores ?tenantId into the picker without running anything', () => {
      configure({ query: { tenantId: '4' } });

      expect(fixture.componentInstance.tenantId()).toBe(4);
      expect(fixture.componentInstance.tenantControl.value).toBe(4);
      expect(fixture.componentInstance.isAllTenantsRun()).toBe(false);
      expect(api.queueReconciliation).not.toHaveBeenCalled();
      expect(fixture.componentInstance.runStatus()).toBe('idle');
    });

    it('ignores a malformed ?tenantId rather than scoping a write to garbage', () => {
      configure({ query: { tenantId: 'abc' } });

      expect(fixture.componentInstance.tenantId()).toBeNull();
      expect(api.queueReconciliation).not.toHaveBeenCalled();
    });

    /** The warning is on the screen before the button, not in a tooltip after it. */
    it('states up front that the run changes data', () => {
      configure();

      expect(host().querySelector('.app-card-subtitle')).not.toBeNull();
      expect(host().textContent).toContain('loyalty.reconciliation.subtitle');
    });
  });

  describe('the confirm gate', () => {
    /**
     * The expensive default must never be one stray click away: with no tenant
     * chosen the trigger stays disabled until the platform-wide run is
     * deliberately acknowledged.
     */
    it('disables the trigger until a tenant is chosen or an all-tenants run is acknowledged', () => {
      configure();
      const button = host().querySelector<HTMLButtonElement>(
        '[data-testid="loyalty-reconciliation-run"]',
      )!;

      expect(fixture.componentInstance.canRun()).toBe(false);
      expect(button.disabled).toBe(true);

      acknowledgeAllTenants();
      expect(fixture.componentInstance.canRun()).toBe(true);
      expect(button.disabled).toBe(false);
    });

    it('refuses to run at all while the gate is closed', () => {
      configure();

      fixture.componentInstance.run();

      expect(dialog.open).not.toHaveBeenCalled();
      expect(api.queueReconciliation).not.toHaveBeenCalled();
    });

    it('retires the all-tenants acknowledgement as soon as a tenant is picked', () => {
      configure();
      acknowledgeAllTenants();

      selectTenant(4);

      expect(fixture.componentInstance.allTenantsAcknowledged()).toBe(false);
      expect(fixture.componentInstance.isAllTenantsRun()).toBe(false);
    });

    it('fires only after the dialog is accepted', () => {
      configure();
      acknowledgeAllTenants();

      fixture.componentInstance.run();

      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(dialog.open.mock.calls[0]![0]).toBe(ConfirmDialogComponent);
      expect(api.queueReconciliation).toHaveBeenCalledTimes(1);
      expect(api.queueReconciliation).toHaveBeenCalledWith(undefined);
    });

    it('issues nothing when the dialog is dismissed', () => {
      configure();
      dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
      acknowledgeAllTenants();

      fixture.componentInstance.run();

      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(api.queueReconciliation).not.toHaveBeenCalled();
      expect(fixture.componentInstance.runStatus()).toBe('idle');
    });

    /** The dialog copy names the blast radius, and marks it destructive. */
    it('warns about every tenant on a platform-wide run', () => {
      configure();
      acknowledgeAllTenants();

      fixture.componentInstance.run();

      expect(dialog.open.mock.calls[0]![1].data).toEqual({
        title: 'loyalty.reconciliation.confirm.allTitle',
        body: 'loyalty.reconciliation.confirm.allBody',
        confirmLabel: 'loyalty.reconciliation.confirm.action',
        destructive: true,
      });
    });

    it('names the tenant on a narrowed run', () => {
      configure();
      selectTenant(4);

      fixture.componentInstance.run();

      expect(dialog.open.mock.calls[0]![1].data).toEqual({
        title: 'loyalty.reconciliation.confirm.tenantTitle',
        body: 'loyalty.reconciliation.confirm.tenantBody',
        bodyParams: { tenant: 'Acme' },
        confirmLabel: 'loyalty.reconciliation.confirm.action',
      });
      expect(api.queueReconciliation).toHaveBeenCalledWith(4);
    });

    /**
     * There is exactly one control that can reach this endpoint, and it always
     * goes through the dialog. A second "refresh" affordance would re-run the
     * whole job silently.
     */
    it('offers no silent refresh — a re-run reopens the dialog', () => {
      configure();
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();

      const triggers = Array.from(host().querySelectorAll('button[data-testid]')).map((node) =>
        node.getAttribute('data-testid'),
      );
      expect(triggers).toEqual(['loyalty-reconciliation-run']);
      expect(host().textContent).toContain('loyalty.reconciliation.actions.rerun');

      fixture.componentInstance.run();
      expect(dialog.open).toHaveBeenCalledTimes(2);
      expect(api.queueReconciliation).toHaveBeenCalledTimes(2);
    });
  });

  describe('while running', () => {
    let pending: Subject<LoyaltyReconciliationQueued | undefined>;

    beforeEach(() => {
      pending = new Subject<LoyaltyReconciliationQueued | undefined>();
      configure({ response: pending });
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();
    });

    it('shows the long-running indeterminate treatment and disables the trigger', () => {
      expect(fixture.componentInstance.runStatus()).toBe('running');
      expect(fixture.componentInstance.canRun()).toBe(false);
      const running = host().querySelector('[data-testid="loyalty-reconciliation-running"]')!;
      expect(running).not.toBeNull();
      expect(running.getAttribute('aria-live')).toBe('polite');
      expect(running.textContent).toContain('loyalty.reconciliation.running.description');
      expect(
        host().querySelector<HTMLButtonElement>('[data-testid="loyalty-reconciliation-run"]')!
          .disabled,
      ).toBe(true);
    });
  });

  describe('the result', () => {
    it('summarises the run and lists the per-tenant results', () => {
      configure();
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();

      expect(fixture.componentInstance.runStatus()).toBe('done');
      expect(host().querySelector('[data-testid="loyalty-reconciliation-summary"]')).not.toBeNull();
      expect(host().querySelectorAll('tbody tr, .tagus-table-card').length).toBeGreaterThan(0);
      expect(host().textContent).toContain('Acme');
      expect(fixture.componentInstance.count(3)).toBe('3');
    });

    /**
     * The queue endpoint resolves `tenant_name` per job row; the tenant
     * reference prefers it over the cached session-wide dropdown.
     */
    it('prefers the attached tenant name in the per-tenant results', () => {
      configure({
        response: of({
          tenants_queued: 1,
          jobs: [
            {
              tenant_id: 4,
              tenant_name: 'Payload Tenant',
              job_id: '6f1c0a2e-0000-4000-8000-000000000002',
            },
          ],
        }),
      });
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();

      const cell = host().querySelector('td.mat-column-tenant_id')!;
      expect(cell.textContent).toContain('Payload Tenant');
      expect(cell.textContent).not.toContain('#4');
      expect(fixture.componentInstance.tenantName(4)).toBe('Acme');
    });

    /**
     * The payload carries no account ids and no drift amounts, so this link is
     * the only way to see what the run found — the workflow the API supports.
     */
    it('links through to the alerts queue, scoped to what the run covered', () => {
      configure();
      selectTenant(4);
      fixture.componentInstance.run();
      fixture.detectChanges();

      expect(fixture.componentInstance.alertsQueryParams()).toEqual({ tenantId: 4 });
      const link = host().querySelector<HTMLAnchorElement>(
        '[data-testid="loyalty-reconciliation-view-alerts"]',
      )!;
      expect(link).not.toBeNull();
      expect(link.getAttribute('href')).toBe('/loyalty/risk-alerts?tenantId=4');
    });

    it('links unscoped after a platform-wide run', () => {
      configure();
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();

      expect(fixture.componentInstance.alertsQueryParams()).toEqual({});
      expect(
        host()
          .querySelector('[data-testid="loyalty-reconciliation-view-alerts"]')!
          .getAttribute('href'),
      ).toBe('/loyalty/risk-alerts');
    });

    /**
     * The three ACL keys are independent: holding `loyalty.reconcile` says
     * nothing about `loyalty.risk-monitor`, so the follow-up link is gated on
     * its own destination's key.
     */
    it('hides the alerts link from an operator without the risk-monitor key', () => {
      configure({ permissions: [LOYALTY_PERMISSIONS.reconcile] });
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();

      expect(fixture.componentInstance.hasQueued()).toBe(true);
      expect(host().querySelector('[data-testid="loyalty-reconciliation-view-alerts"]')).toBeNull();
      // The run itself is still allowed — one denial does not imply another.
      expect(host().querySelector('[data-testid="loyalty-reconciliation-run"]')).not.toBeNull();
    });

    it('reports zero queued jobs and keeps the risk queue available', () => {
      configure({ response: of({ tenants_queued: 0, jobs: [] }) });
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();

      expect(fixture.componentInstance.hasQueued()).toBe(false);
      expect(host().querySelector('[data-testid="loyalty-reconciliation-clean"]')).not.toBeNull();
      expect(
        host().querySelector('[data-testid="loyalty-reconciliation-view-alerts"]'),
      ).not.toBeNull();
      expect(host().textContent).toContain('loyalty.reconciliation.noTenants');
    });

    it('treats a missing body as a run that queued nothing, not an error', () => {
      configure({ response: of(undefined) });
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();

      expect(fixture.componentInstance.runStatus()).toBe('done');
      expect(fixture.componentInstance.result()).toEqual({ tenants_queued: 0, jobs: [] });
    });
  });

  describe('on failure', () => {
    beforeEach(() => {
      configure({
        response: throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError),
      });
      acknowledgeAllTenants();
      fixture.componentInstance.run();
      fixture.detectChanges();
    });

    /**
     * A 5xx here may mean the run exhausted time or memory **after** writing
     * some alerts. Re-issuing it automatically would repeat the whole job, so
     * recovery is a deliberate re-run back through the dialog.
     */
    it('does not retry automatically', () => {
      expect(fixture.componentInstance.runStatus()).toBe('error');
      expect(api.queueReconciliation).toHaveBeenCalledTimes(1);
      expect(host().textContent).toContain('loyalty.reconciliation.error.title');
      expect(host().textContent).toContain('loyalty.reconciliation.error.note');
    });

    it('offers no retry button on the error state itself', () => {
      const errorState = host().querySelector('app-error-state')!;
      expect(errorState.querySelector('button')).toBeNull();
    });

    it('recovers only through the guarded trigger', () => {
      fixture.componentInstance.run();

      expect(dialog.open).toHaveBeenCalledTimes(2);
      expect(api.queueReconciliation).toHaveBeenCalledTimes(2);
    });

    it('surfaces the API message', () => {
      expect(fixture.componentInstance.errorMessage()).toBe('Boom');
    });
  });

  describe('scope in the URL', () => {
    it('writes the picked tenant as camelCase tenantId and clears it with null', () => {
      configure();

      selectTenant(4);
      expect(navigate).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: { tenantId: 4 },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );

      selectTenant(null);
      expect(navigate).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({ queryParams: { tenantId: null } }),
      );
    });

    it('does not navigate while restoring the scope from the URL', () => {
      configure({ query: { tenantId: '4' } });

      expect(navigate).not.toHaveBeenCalled();
    });

    /** The all-tenants badge is the cross-tenant marker on this screen. */
    it('keeps scope in the form without a duplicate header badge', () => {
      configure();
      expect(host().querySelector('[data-testid="loyalty-reconciliation-all-tenants"]')).toBeNull();
      expect(host().querySelectorAll('app-entity-select')).toHaveLength(1);

      selectTenant(4);
      expect(host().querySelector('[data-testid="loyalty-reconciliation-all-tenants"]')).toBeNull();
    });
  });
});

function runResult(): LoyaltyReconciliationQueued {
  return {
    tenants_queued: 1,
    jobs: [{ tenant_id: 4, tenant_name: 'Acme', job_id: '6f1c0a2e-0000-4000-8000-000000000001' }],
  };
}
