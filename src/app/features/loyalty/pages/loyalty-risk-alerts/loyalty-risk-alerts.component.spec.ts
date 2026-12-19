import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { LoyaltyRiskAlertStatus } from '@domain/enums/loyalty-risk-alert-status';
import { LoyaltyRiskAlert } from '@domain/models/loyalty.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LoyaltyRiskAlertsComponent } from './loyalty-risk-alerts.component';

describe('LoyaltyRiskAlertsComponent', () => {
  let fixture: ComponentFixture<LoyaltyRiskAlertsComponent>;
  let api: { riskAlerts: ReturnType<typeof vi.fn> };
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
    response?: Observable<Paginated<LoyaltyRiskAlert> | undefined>;
    query?: Record<string, string>;
    permissions?: readonly PermissionKey[];
  }

  function configure(options: ConfigureOptions = {}) {
    api = { riskAlerts: vi.fn(() => options.response ?? of(alertPage([alertRow()]))) };
    navigate = vi.fn(() => Promise.resolve(true));
    const queryParamMap = convertToParamMap(options.query ?? { page: '1' });

    TestBed.configureTestingModule({
      imports: [LoyaltyRiskAlertsComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: LoyaltyApiService, useValue: api },
        { provide: TenantsApiService, useValue: tenantsApiStub() },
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

    if (options.permissions) {
      signInWith(options.permissions);
    }
    TestBed.inject(Router).navigate = navigate as unknown as Router['navigate'];
    fixture = TestBed.createComponent(LoyaltyRiskAlertsComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('displays recorded expected, actual and signed drift without recomputing them', () => {
    configure({
      response: of(
        alertPage([
          alertRow({ evidence: { ledger_sum: 100, cached_balance: 75, difference: -25 } }),
        ]),
      ),
    });
    expect(host().querySelector('td.mat-column-points')?.textContent).toContain('100 / 75');
    expect(
      host().querySelector('td.mat-column-drift .loyalty-alerts__negative')?.textContent,
    ).toContain('-25');
    expect(
      fixture.componentInstance.evidencePoint(alertRow({ evidence: {} }), 'difference'),
    ).toBeNull();
  });

  it('loads the queue from the URL query and renders the rows', () => {
    configure();

    expect(api.riskAlerts).toHaveBeenCalledTimes(1);
    expect(api.riskAlerts.mock.calls[0]![0].page).toBe(1);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host().querySelectorAll('tbody tr').length).toBe(1);
    // The attached `tenant_name` leads; the cached lookup covers rows enriched
    // before the attribute existed (Constraint 9: no `with('tenant')` here).
    expect(host().textContent).toContain('Acme');
  });

  /**
   * `platformRiskAlerts()` attaches `tenant_name` as a display-only attribute.
   * The table's `referenceName` prefers it over the session-cached dropdown.
   */
  it('prefers the attached tenant name for the tenant reference', () => {
    const enriched = alertRow({ tenant_name: 'Payload Tenant' });
    configure({ response: of(alertPage([enriched])) });

    expect(fixture.componentInstance.tenantLabel(enriched)).toBe('Payload Tenant');
    expect(host().querySelector('td.mat-column-tenant_name')?.textContent).toContain(
      'Payload Tenant',
    );
    expect(fixture.componentInstance.tenantLabel(alertRow({ tenant_name: undefined }))).toBe(
      'Acme',
    );
  });

  /**
   * `order_number` rides the attached attributes: the order reference renders
   * the shared name+ID treatment, linked to the order detail.
   */
  it('links the order by its number without the internal id beside it', () => {
    configure({
      permissions: ['orders.show', 'refunds.show', 'tenants.show'],
      response: of(
        alertPage([{ ...alertRow(), order_id: 367, order_number: 'ORD-367', refund_id: 21 }]),
      ),
    });
    fixture.componentInstance.toggleDetails(
      alertRow({ order_id: 367, order_number: 'ORD-367', refund_id: 21 }),
    );
    fixture.detectChanges();

    const details = host().querySelector('[data-testid="loyalty-alerts-details"]')!;
    const orderCell = [...details.querySelectorAll('dd')].find((dd) =>
      dd.querySelector('a')?.getAttribute('href')?.includes('/orders/367'),
    )!;
    expect(orderCell).not.toBeNull();
    expect(orderCell.textContent).toContain('ORD-367');
    expect(orderCell.textContent).not.toContain('#367');

    // No readable refund number exists: the id is canonical, rendered through
    // the shared muted label, still linked to the refund detail.
    const refundCell = [...details.querySelectorAll('dd')].find((dd) =>
      dd.querySelector('a')?.getAttribute('href')?.includes('/refunds/21'),
    )!;
    expect(refundCell.textContent).toContain('#21');
    expect(refundCell.querySelector('a')).not.toBeNull();
  });

  /**
   * `platformRiskAlerts()` reads `tenant_id` and `status` and nothing else —
   * no search clause, and ordering is a fixed `latest()`. A search box or a
   * sortable header would be a control the endpoint cannot honour.
   */
  it('offers two filters, no search box and no sortable column', () => {
    configure();

    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'status',
    ]);
    expect(host().querySelector('.filter-bar__search-input')).toBeNull();

    // `data-table` always renders Material's sort-header wrapper and disables it
    // per column, so the honest assertion is that every header is disabled —
    // an enabled one would offer an ordering the endpoint cannot honour.
    const headers = [...host().querySelectorAll('th .mat-sort-header-container')];
    expect(headers.length).toBeGreaterThan(0);
    expect(headers.every((header) => header.closest('.mat-sort-header-disabled') !== null)).toBe(
      true,
    );
  });

  /**
   * Monitoring only: the admin guard exposes no resolve, dismiss, assign or
   * note endpoint, and no export. The one control is the row's detail toggle.
   */
  it('renders no triage action, no bulk selection and no export', () => {
    configure();

    expect(host().querySelector('app-export-button')).toBeNull();
    expect(host().querySelector('mat-checkbox')).toBeNull();
    expect(host().textContent).not.toMatch(/actions\.(resolve|dismiss|assign|export|delete)/);
    const actions = host().querySelector('td.mat-column-actions')!;
    expect(actions.querySelectorAll('button').length).toBe(1);
  });

  /** No show route exists, so `public_id` is displayed and never linked. */
  it('shows the reference without linking it', () => {
    configure();
    const cell = host().querySelector('td.mat-column-public_id')!;

    expect(cell.textContent).toContain('1e5a0000-0000-4000-8000-000000000000');
    expect(cell.querySelector('a')).toBeNull();
  });

  describe('unknown enum integers (Constraint 6)', () => {
    /**
     * `type` and `severity` are bare tinyints with no backend enum class —
     * their meanings live only in a migration comment, so a value outside the
     * transcribed set is possible and must not throw or blank the cell.
     */
    it('degrades an unrecognised type and severity to a neutral chip showing the raw number', () => {
      configure({ response: of(alertPage([{ ...alertRow(), type: 7, severity: 9 }])) });
      const row = { ...alertRow(), type: 7, severity: 9 };

      expect(fixture.componentInstance.typeLabel(row)).toBe('#7');
      expect(fixture.componentInstance.severityLabel(row)).toBe('#9');
      expect(fixture.componentInstance.typeVariant(7)).toBe('neutral');
      expect(fixture.componentInstance.severityVariant(9)).toBe('neutral');
      expect(host().textContent).toContain('#7');
      expect(host().querySelector('td.mat-column-type .badge')).not.toBeNull();
    });

    it('labels the documented values and reserves danger for the reconciliation ones', () => {
      configure();
      const row = alertRow();

      expect(fixture.componentInstance.typeLabel(row)).toBe('loyalty.riskAlerts.type.1');
      expect(fixture.componentInstance.severityLabel(row)).toBe('loyalty.riskAlerts.severity.2');
      expect(fixture.componentInstance.statusLabel(row)).toBe('loyalty.riskAlerts.status.1');
      expect(fixture.componentInstance.typeVariant(1)).toBe('danger');
      expect(fixture.componentInstance.severityVariant(3)).toBe('danger');
      expect(fixture.componentInstance.statusVariant(LoyaltyRiskAlertStatus.OPEN)).toBe('danger');
      expect(fixture.componentInstance.statusVariant(LoyaltyRiskAlertStatus.RESOLVED)).toBe(
        'success',
      );
    });

    it('falls back to the em dash when the column is null rather than rendering nothing', () => {
      const row = { ...alertRow(), type: null, severity: null, status: null };
      configure({ response: of(alertPage([row])) });

      expect(fixture.componentInstance.typeLabel(row)).toBe('loyalty.emptyValue');
      expect(fixture.componentInstance.severityLabel(row)).toBe('loyalty.emptyValue');
      expect(fixture.componentInstance.statusLabel(row)).toBe('loyalty.emptyValue');
    });
  });

  describe('the detail panel', () => {
    /** Rendered from the row already in the table: there is no show endpoint. */
    it('expands in place without issuing a second request', () => {
      configure();

      fixture.componentInstance.toggleDetails(alertRow());
      fixture.detectChanges();

      expect(api.riskAlerts).toHaveBeenCalledTimes(1);
      expect(host().querySelector('[data-testid="loyalty-alerts-details"]')).not.toBeNull();

      fixture.componentInstance.closeDetails();
      fixture.detectChanges();
      expect(host().querySelector('[data-testid="loyalty-alerts-details"]')).toBeNull();
    });

    it('labels the known evidence keys from the reconciliation writer', () => {
      configure();

      fixture.componentInstance.toggleDetails(alertRow());
      fixture.detectChanges();
      const details = host().querySelector('[data-testid="loyalty-alerts-details"]')!;

      expect(details.textContent).toContain('loyalty.riskAlerts.evidence.cached_balance');
      expect(details.textContent).toContain('loyalty.riskAlerts.evidence.reserved_difference');
      expect(details.textContent).toContain('-25');
    });

    /**
     * Constraint 8: rows are raw models with no Resource, and alerts written
     * by a path other than reconciliation carry a different `evidence` shape.
     * An unknown key set must render humanized, not throw and not be dropped.
     */
    it('renders an unknown evidence key set safely', () => {
      const row = {
        ...alertRow(),
        type: 3,
        evidence: { redemption_velocity: 42, window_minutes: 5, flagged: true },
      };
      configure({ response: of(alertPage([row])) });

      expect(() => {
        fixture.componentInstance.toggleDetails(row);
        fixture.detectChanges();
      }).not.toThrow();

      const details = host().querySelector('[data-testid="loyalty-alerts-details"]')!;
      expect(details.textContent).toContain('Redemption Velocity');
      expect(details.textContent).toContain('42');
      expect(details.textContent).toContain('Window Minutes');
    });

    it('renders an empty evidence blob without breaking the panel', () => {
      const row = { ...alertRow(), evidence: null };
      configure({ response: of(alertPage([row])) });

      fixture.componentInstance.toggleDetails(row);
      fixture.detectChanges();

      expect(host().querySelector('app-json-viewer')).not.toBeNull();
    });

    /**
     * `assigned_type` / `resolver_type` are `nullableMorphs` on a module that
     * never calls `enforceMorphMap`, so a raw PHP FQCN can arrive. That string
     * must never reach the screen.
     */
    it('maps a raw FQCN actor to a label and never prints the class name', () => {
      const row = {
        ...alertRow(),
        assigned_type: 'Modules\\Admin\\App\\Models\\Admin',
        assigned_id: 12,
        resolver_type: 'Modules\\Unknown\\App\\Models\\Ghost',
        resolver_id: 3,
      };
      configure({ response: of(alertPage([row])) });

      fixture.componentInstance.toggleDetails(row);
      fixture.detectChanges();

      expect(fixture.componentInstance.actorLabel(row.assigned_type, row.assigned_id)).toBe(
        'loyalty.riskAlerts.actors.admin #12',
      );
      expect(fixture.componentInstance.actorLabel(row.resolver_type, row.resolver_id)).toBe(
        'loyalty.riskAlerts.actors.unknown #3',
      );
      expect(host().textContent).not.toContain('Modules\\');
    });

    it('shows empty values for an unassigned, unresolved alert', () => {
      configure();

      expect(fixture.componentInstance.actorLabel(null, null)).toBe('loyalty.emptyValue');
      fixture.componentInstance.toggleDetails(alertRow());
      fixture.detectChanges();
      const details = Array.from(host().querySelectorAll('dt'));
      for (const field of ['assigned', 'resolver', 'note']) {
        const label = details.find(
          (term) => term.textContent?.trim() === 'loyalty.riskAlerts.details.' + field,
        );
        expect(label?.nextElementSibling?.textContent?.trim()).toBe('loyalty.emptyValue');
      }
    });
  });

  describe('empty states', () => {
    /**
     * A bad `tenant_id` or `status` is a 200 with zero rows, not a 422 — so a
     * typo and a genuinely clean queue look identical unless the active
     * filters are echoed back.
     */
    it('distinguishes a filtered-empty queue and echoes the active filters', () => {
      configure({ response: of(alertPage([])), query: { status: '1', tenantId: '4' } });

      expect(fixture.componentInstance.isFiltered()).toBe(true);
      expect(host().textContent).toContain('loyalty.riskAlerts.filteredEmpty.title');
      expect(host().textContent).not.toContain('loyalty.riskAlerts.empty.title');
      expect(fixture.componentInstance.activeFilterSummary()).toBe(
        'loyalty.riskAlerts.filters.tenant: Acme · loyalty.riskAlerts.filters.status: loyalty.riskAlerts.status.1',
      );
      expect(host().textContent).toContain('Acme');
    });

    it('renders the genuinely-empty state when nothing is narrowing the queue', () => {
      configure({ response: of(alertPage([])) });

      expect(fixture.componentInstance.isFiltered()).toBe(false);
      expect(host().textContent).toContain('loyalty.riskAlerts.empty.title');
      expect(host().textContent).not.toContain('loyalty.riskAlerts.filteredEmpty.title');
    });

    it('clears the filters back to an unscoped queue', () => {
      configure({ response: of(alertPage([])), query: { status: '1', tenantId: '4' } });

      fixture.componentInstance.clearFilters();

      expect(navigate).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: { search: null, page: null, tenantId: null, status: null },
        }),
      );
    });
  });

  /** Cross-tenant list: the badge marks an unscoped view (plan §5.2). */
  it('shows the all-tenants badge only while no tenant filter is applied', () => {
    configure();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(host().querySelector('[data-testid="loyalty-alerts-all-tenants"]')).not.toBeNull();

    TestBed.resetTestingModule();
    configure({ query: { tenantId: '4' } });
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
    expect(host().querySelector('[data-testid="loyalty-alerts-all-tenants"]')).toBeNull();
  });

  /**
   * Constraint 3: the server's `pagination` block has no `per_page`, `from` or
   * `to`. The service restores the requested size; the pager must render from
   * what it is given rather than recomputing it.
   */
  it('pages from the partial pagination block with the requested size', () => {
    configure({
      response: of({
        items: [alertRow()],
        pagination: {
          total: 76,
          per_page: 25,
          current_page: 4,
          last_page: 4,
          from: null,
          to: null,
        },
      }),
      query: { page: '4', per_page: '25' },
    });

    expect(fixture.componentInstance.page()?.pagination.per_page).toBe(25);
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50, 100]);
    expect(fixture.componentInstance.defaultPageSize).toBe(15);

    fixture.componentInstance.applyPage({ page: 2, per_page: 50 });
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { page: 2, per_page: 50 } }),
    );
  });

  it('drops the open detail panel when the list is refetched', () => {
    configure();
    fixture.componentInstance.toggleDetails(alertRow());
    fixture.detectChanges();
    expect(host().querySelector('[data-testid="loyalty-alerts-details"]')).not.toBeNull();

    fixture.componentInstance.retry();
    fixture.detectChanges();

    expect(fixture.componentInstance.selected()).toBeNull();
    expect(host().querySelector('[data-testid="loyalty-alerts-details"]')).toBeNull();
  });

  it('renders the error state with the API message and retries on demand', () => {
    configure({ response: throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError) });

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Boom');
    expect(host().textContent).toContain('loyalty.riskAlerts.error.title');

    fixture.componentInstance.retry();
    expect(api.riskAlerts).toHaveBeenCalledTimes(2);
  });
});

function alertPage(items: readonly LoyaltyRiskAlert[]): Paginated<LoyaltyRiskAlert> {
  return {
    items: items as LoyaltyRiskAlert[],
    pagination: {
      total: items.length,
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: null,
      to: null,
    },
  };
}

/** The row a reconciliation run writes: `type = 1`, `severity = 2`. */
function alertRow(overrides: Partial<LoyaltyRiskAlert> = {}): LoyaltyRiskAlert {
  return {
    id: 88,
    public_id: '1e5a0000-0000-4000-8000-000000000000',
    tenant_id: 4,
    tenant_name: 'Acme',
    loyalty_account_id: 512,
    order_id: null,
    order_number: null,
    refund_id: null,
    adjustment_request_id: null,
    type: 1,
    severity: 2,
    status: LoyaltyRiskAlertStatus.OPEN,
    evidence: {
      cached_balance: 1200,
      ledger_sum: 1150,
      difference: 50,
      lot_remaining_sum: 1100,
      lot_difference: 100,
      cached_reserved: 0,
      active_reservation_sum: 25,
      reserved_difference: -25,
    },
    assigned_type: null,
    assigned_id: null,
    resolver_type: null,
    resolver_id: null,
    resolved_at: null,
    resolution_note: null,
    created_at: '2026-08-05T10:00:00.000000Z',
    updated_at: '2026-08-05T10:00:00.000000Z',
    ...overrides,
  };
}
