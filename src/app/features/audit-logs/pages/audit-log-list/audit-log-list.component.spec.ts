import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuditLog } from '@domain/models/audit-log.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import { AuditLogListComponent } from './audit-log-list.component';

describe('AuditLogListComponent', () => {
  let fixture: ComponentFixture<AuditLogListComponent>;
  let api: {
    listRecords: ReturnType<typeof vi.fn>;
    exportFile: ReturnType<typeof vi.fn>;
    queueExport: ReturnType<typeof vi.fn>;
  };

  function configure(providers: unknown[] = []) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = {
      listRecords: vi.fn(() => of(page([auditRow()]))),
      exportFile: vi.fn(() => of(new Blob())),
      queueExport: vi.fn(() => of({ job_id: 'test' })),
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

  it('uses the header tenant for queued exports even with a conflicting field', () => {
    const component = fixture.componentInstance;
    vi.spyOn(component.tenantScope, 'tenantId').mockReturnValue(4);
    component.queueAuditExport('2026-01-01', '2026-01-02', '9');
    expect(api.queueExport).toHaveBeenCalledWith({
      from: '2026-01-01',
      to: '2026-01-02',
      tenantId: 4,
    });
    expect(component.auditQueueStatus()).toBe('queued');
  });

  it('allows an explicit store or all stores in the global workspace', () => {
    const component = fixture.componentInstance;
    component.queueAuditExport('2026-01-01', '2026-01-02', '9');
    component.queueAuditExport('2026-01-01', '2026-01-02');
    expect(api.queueExport).toHaveBeenNthCalledWith(1, {
      from: '2026-01-01',
      to: '2026-01-02',
      tenantId: '9',
    });
    expect(api.queueExport).toHaveBeenNthCalledWith(2, { from: '2026-01-01', to: '2026-01-02' });
  });

  it('renders no create or mutation control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-audit-log"]')).toBeNull();
    expect(host.textContent).not.toContain('auditLogs.actions.create');
  });

  it('leaves store selection to the workspace header', () => {
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual([
      'event',
      'subjectType',
      'subjectId',
      'causerType',
      'causerId',
      'dateRange',
    ]);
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

  it('humanizes unknown events and suppresses a duplicate description', () => {
    const component = fixture.componentInstance;
    expect(component.eventLabel({ ...auditRow(), event: 'future.custom-event' })).toBe(
      'Custom event',
    );
    expect(component.descriptionText(auditRow())).toBe('');
    expect(component.columns().map((column) => column.key)).not.toContain('description');
    expect(component.descriptionText({ ...auditRow(), description: 'Changed the price' })).toBe(
      'Changed the price',
    );
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[title="updated"]'),
    ).not.toBeNull();
  });

  describe('polymorphic types', () => {
    it('never renders a raw FQCN for subject or causer', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).not.toContain('Modules\\');
      expect(host.textContent).not.toContain('App\\Models');
    });

    it('uses a quiet ID fallback when the resource supplies no subject name', () => {
      expect(fixture.componentInstance.subjectLabel(auditRow())).toBe('Product #12');
    });

    it('links only the causer kinds with an implemented detail route', () => {
      const component = fixture.componentInstance;
      expect(component.causerDestination(auditRow())).toBe('admin');
      // Product has a detail route, but it is not one of the four audit actor
      // kinds `auditEntityType()` maps, so it stays plain text.
      expect(component.subjectDestination(auditRow())).toBeNull();
      expect(
        component.subjectDestination({
          ...auditRow(),
          subject_type: 'Modules\\User\\App\\Models\\User',
        }),
      ).toBe('user');
    });
  });

  describe('the synchronous export (AUDIT-OPEN-1 closed)', () => {
    it('renders the shared export button in sync mode and streams the current filters', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('app-export-button')).not.toBeNull();

      fixture.componentInstance.exportApi.download().subscribe();
      expect(api.exportFile).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
    });
  });

  it('hides the export button from an admin without audit-logs.export', async () => {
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
