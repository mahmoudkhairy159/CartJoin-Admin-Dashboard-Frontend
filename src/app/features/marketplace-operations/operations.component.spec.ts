import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { OperationsApiService } from './operations-api.service';
import { OperationsComponent } from './operations.component';
import { OperationsSummary, QueueItem } from './operations.models';
import { Paginated } from '@core/models/paginated.model';
import { SessionStore } from '@core/auth/session.store';
import { Administrator } from '@domain/models/admin.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';

describe('Operations store filter changes', () => {
  it('clears old rows and counts and ignores an older store response', async () => {
    const tenantId = signal<number | null>(3);
    const summaries: Subject<OperationsSummary>[] = [];
    const queues: Subject<Paginated<QueueItem>>[] = [];
    const api = {
      summary: vi.fn(() => {
        const response = new Subject<OperationsSummary>();
        summaries.push(response);
        return response;
      }),
      queue: vi.fn(() => {
        const response = new Subject<Paginated<QueueItem>>();
        queues.push(response);
        return response;
      }),
    };
    const params = convertToParamMap({
      section: 'queues',
      queue: 'required-evidence',
      tenantId: '9',
      queue_page: '2',
    });
    await TestBed.configureTestingModule({
      imports: [OperationsComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: TenantScopeService, useValue: { tenantId } },
        { provide: OperationsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: new Subject(), snapshot: { queryParamMap: params } },
        },
      ],
    })
      .overrideComponent(OperationsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const fixture = TestBed.createComponent(OperationsComponent);
    fixture.detectChanges();
    expect(api.summary).toHaveBeenLastCalledWith(3);
    expect(api.queue).toHaveBeenLastCalledWith('required-evidence', 2, 3);
    const summary = {
      cases: { open: 1, response_received: 0, warning: 0, resolved: 0, dismissed: 0, overdue: 0 },
      pending_order_projections: 0,
      generated_at: '2026-11-18T10:00:00Z',
    };
    summaries[0]!.next(summary);
    tenantId.set(6);
    fixture.detectChanges();
    expect(fixture.componentInstance.summary()).toBeNull();
    expect(fixture.componentInstance.queue()).toBeNull();
    expect(api.queue).toHaveBeenLastCalledWith('required-evidence', 2, 6);
    summaries[0]!.next(summary);
    queues[0]!.error({ statusCode: 500, message: 'Old store failure' });
    expect(fixture.componentInstance.summary()).toBeNull();
    expect(fixture.componentInstance.queueError()).toBe('');
    summaries[1]!.next({ ...summary, cases: { ...summary.cases, open: 4 } });
    expect(fixture.componentInstance.summary()?.cases.open).toBe(4);
    tenantId.set(null);
    fixture.detectChanges();
    expect(api.summary).toHaveBeenLastCalledWith(9);
  });

  it('enforces finance queue access even for a deep link and clears a case on a store switch', async () => {
    const tenantId = signal<number | null>(3);
    const api = {
      summary: vi.fn(() => new Subject()),
      queue: vi.fn(() => new Subject()),
    };
    const params = convertToParamMap({ section: 'queues', queue: 'payment-reconciliation' });
    await TestBed.configureTestingModule({
      imports: [OperationsComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: TenantScopeService, useValue: { tenantId } },
        { provide: OperationsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: new Subject(), snapshot: { queryParamMap: params } },
        },
      ],
    })
      .overrideComponent(OperationsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const fixture = TestBed.createComponent(OperationsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.queueKeys()).not.toContain('payment-reconciliation');
    expect(api.queue).toHaveBeenLastCalledWith('late-dispatch', 1, 3);

    TestBed.inject(SessionStore).setAdmin({
      role: {
        permission_type: RolePermissionType.CUSTOM,
        permissions: ['payment-reconciliation.show'],
      },
    } as Administrator);
    fixture.detectChanges();
    expect(component.queueKeys()).toContain('payment-reconciliation');
    expect(component.queueKeys()).not.toContain('refund-reconciliation');
    expect(api.queue).toHaveBeenLastCalledWith('payment-reconciliation', 1, 3);
    const row = { tenant_id: 3, case_id: '5c2aadce-1725-4db4-8051-eefc1802d888' } as QueueItem;
    component.openReconciliation(row);
    expect(component.reconciliation()?.id).toBe(row.case_id);
    tenantId.set(9);
    fixture.detectChanges();
    expect(component.reconciliation()).toBeNull();
    component.openReconciliation(row);
    expect(component.reconciliation()).toBeNull();
  });

  it('honors COD statement permission when opening a saved link', async () => {
    const params = convertToParamMap({ section: 'cod-statements' });
    await TestBed.configureTestingModule({
      imports: [OperationsComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: TenantScopeService, useValue: { tenantId: signal(null) } },
        { provide: OperationsApiService, useValue: { summary: () => new Subject() } },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: new Subject(), snapshot: { queryParamMap: params } },
        },
      ],
    })
      .overrideComponent(OperationsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const fixture = TestBed.createComponent(OperationsComponent);
    expect(fixture.componentInstance.section()).toBe('cases');
    TestBed.inject(SessionStore).setAdmin({
      role: {
        permission_type: RolePermissionType.CUSTOM,
        permissions: ['shipping-providers.show-cod-statements'],
      },
    } as Administrator);
    expect(fixture.componentInstance.section()).toBe('cod-statements');
  });
});
