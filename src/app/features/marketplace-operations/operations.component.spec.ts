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
});
