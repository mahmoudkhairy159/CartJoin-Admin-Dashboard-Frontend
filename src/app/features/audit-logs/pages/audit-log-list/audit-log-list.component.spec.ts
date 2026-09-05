import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuditLog } from '@domain/models/audit-log.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import { AuditLogListComponent } from './audit-log-list.component';

describe('AuditLogListComponent', () => {
  let fixture: ComponentFixture<AuditLogListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn>; loadExportRows: ReturnType<typeof vi.fn> };

  function configure(providers: unknown[] = []) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = {
      listRecords: vi.fn(() => of(page([auditRow()]))),
      loadExportRows: vi.fn(() => of([auditRow()])),
    };

    return TestBed.configureTestingModule({
      imports: [AuditLogListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: AuditLogsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(pageDropdown([{ id: 4, name: 'Acme' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
        ...(providers as never[]),
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    signInWith(['audit-logs.show', 'audit-logs.export']);
    fixture = TestBed.createComponent(AuditLogListComponent);
    fixture.detectChanges();
  });

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  /** The controller honours `per_page`; the repository pins the ordering. */
  it('declares the server-honoured page sizes and exposes no sort affordance', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('sortState' in fixture.componentInstance).toBe(false);
    expect('applySort' in fixture.componentInstance).toBe(false);

    const host = fixture.nativeElement as HTMLElement;
    // Every header renders as a *disabled* mat-sort-header, so none of them
    // advertises a sort the endpoint would ignore.
    const sortable = host.querySelectorAll('th.mat-sort-header:not(.mat-sort-header-disabled)');
    expect(sortable.length).toBe(0);
    expect(host.querySelector('th[aria-sort="ascending"], th[aria-sort="descending"]')).toBeNull();
  });

  /** Read-only module: three GETs, no FormRequests, so no mutation control anywhere. */
  it('renders no create or mutation control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-audit-log"]')).toBeNull();
    expect(host.textContent).not.toContain('auditLogs.actions.create');
  });

  it('renders every backend-supported filter and no tenant filter', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual([
      'event',
      'subjectType',
      'subjectId',
      'causerType',
      'causerId',
      'dateRange',
    ]);
    // `Admin\AuditLogController` strips `tenant_id`; a control would be dead.
    expect(keys).not.toContain('tenantId');
  });

  it('shows the owning tenant as a column, resolved from the cached lookup', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.columns().map((column) => column.key)).toContain(
      'tenant_name',
    );
    expect(host.textContent).toContain('Acme');
  });

  it('labels a platform-scoped entry rather than printing a null tenant', () => {
    expect(fixture.componentInstance.tenantName({ ...auditRow(), tenant_id: null })).toBe(
      'auditLogs.platformScope',
    );
  });

  describe('polymorphic types', () => {
    it('never renders a raw FQCN for subject or causer', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).not.toContain('Modules\\');
      expect(host.textContent).not.toContain('App\\Models');
    });

    it('reduces an unmapped subject FQCN to a humanized basename', () => {
      expect(fixture.componentInstance.subjectLabel(auditRow())).toBe('Product #12');
    });

    it('links only the causer kinds with an implemented detail route', () => {
      const component = fixture.componentInstance;
      expect(component.causerDestination(auditRow())).toBe('admin');
      // Product has a detail route, but it is not one of the four audit actor
      // kinds `auditEntityType()` maps, so it stays plain text.
      expect(component.subjectDestination(auditRow())).toBeNull();
      expect(
        component.subjectDestination({ ...auditRow(), subject_type: 'Modules\\User\\App\\Models\\User' }),
      ).toBe('user');
    });
  });

  describe('the export that is not a download', () => {
    it('offers a load action, never a file-download button', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="audit-logs-load-matching"]')).not.toBeNull();
      expect(host.querySelector('app-export-button')).toBeNull();
      expect(host.textContent).toContain('auditLogs.export.load');
    });

    it('loads the capped JSON result and reports how many rows arrived', () => {
      const host = fixture.nativeElement as HTMLElement;
      (host.querySelector('[data-testid="audit-logs-load-matching"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(api.loadExportRows).toHaveBeenCalled();
      expect(fixture.componentInstance.exportState()).toBe('ready');
      expect(fixture.componentInstance.exportRows()).toHaveLength(1);
      expect(host.querySelector('[data-testid="audit-logs-export-panel"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="audit-logs-export-capped"]')).toBeNull();
    });

    it('says so when the server 10,000-row cap was reached', () => {
      api.loadExportRows.mockReturnValueOnce(
        of(Array.from({ length: 10000 }, () => auditRow())),
      );
      fixture.componentInstance.loadExportRows();
      fixture.detectChanges();

      expect(fixture.componentInstance.exportHitCap()).toBe(true);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="audit-logs-export-capped"]',
        ),
      ).not.toBeNull();
    });

    it('surfaces a failure inline instead of clearing the list', () => {
      api.loadExportRows.mockReturnValueOnce(
        throwError(() => ({ statusCode: 500, message: 'errors.generic' })),
      );
      fixture.componentInstance.loadExportRows();
      fixture.detectChanges();

      expect(fixture.componentInstance.exportState()).toBe('error');
      expect(fixture.componentInstance.page()?.items).toHaveLength(1);
    });

    it('drops a loaded result when the filters change', () => {
      fixture.componentInstance.loadExportRows();
      expect(fixture.componentInstance.exportRows()).toHaveLength(1);

      fixture.componentInstance.applyFilters({ event: 'deleted' });
      expect(fixture.componentInstance.exportState()).toBe('idle');
      expect(fixture.componentInstance.exportRows()).toEqual([]);
    });
  });

  it('hides the load action from an admin without audit-logs.export', async () => {
    TestBed.resetTestingModule();
    await configure();
    signInWith(['audit-logs.show']);
    const scoped = TestBed.createComponent(AuditLogListComponent);
    scoped.detectChanges();

    expect(
      (scoped.nativeElement as HTMLElement).querySelector(
        '[data-testid="audit-logs-load-matching"]',
      ),
    ).toBeNull();
  });

  it('links a row to its detail route', () => {
    expect(fixture.componentInstance.detailLink(auditRow())).toEqual(['/audit-logs', 4001]);
  });
});

function page(items: readonly AuditLog[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

function pageDropdown(items: readonly { id: number; name: string }[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: items.length,
    },
  };
}

function auditRow(): AuditLog {
  return {
    id: 4001,
    tenant_id: 4,
    log_name: 'audit',
    description: 'updated',
    event: 'updated',
    batch_uuid: null,
    subject_type: 'Modules\\Product\\App\\Models\\Product',
    subject_id: 12,
    causer_type: 'Modules\\Admin\\App\\Models\\Admin',
    causer_id: 1,
    properties: { attributes: { price: '10.00' } },
    created_at: '2026-08-30T10:04:11+00:00',
    updated_at: '2026-08-30T10:04:11+00:00',
  };
}
