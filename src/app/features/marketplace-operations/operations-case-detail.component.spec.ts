import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { OperationsActorType } from '@domain/enums/operations-actor-type';
import { ServiceCaseStatus } from '@domain/enums/service-case-status';
import { OperationsApiService } from './operations-api.service';
import { OperationsCaseDetailComponent } from './operations-case-detail.component';
import { CaseEvent, ServiceCase } from './operations.models';

const row = (overrides: Partial<ServiceCase> = {}): ServiceCase => ({
  id: 7,
  kind: 4,
  status: 2,
  revision: 5,
  tenant_id: 3,
  tenant_name: 'Store Three',
  vendor_id: 9,
  vendor_name: 'Vendor Nine',
  title: 'Delivery clarification',
  message: 'Please clarify the dispatch evidence.',
  order_id: null,
  document_id: null,
  source_reference: null,
  owner_id: 4,
  owner_name: 'Reviewer',
  owner_active: true,
  due_at: '2026-11-19T11:25:37Z',
  created_at: '2026-11-18T10:00:00Z',
  can_appeal: false,
  events: [],
  history_before_id: null,
  ...overrides,
});
const event = (id: number, revision = id): CaseEvent => ({
  id,
  result_revision: revision,
  event_kind: 2,
  actor_type: OperationsActorType.VENDOR,
  actor_id: 9,
  actor_name: 'Vendor Reviewer',
  from_status: 1,
  to_status: 2,
  message: 'Recorded response',
  changes: {},
  occurred_at: '2026-11-18T10:00:00Z',
});

describe('Platform operations review safeguards', () => {
  let component: OperationsCaseDetailComponent;
  let api: {
    show: ReturnType<typeof vi.fn>;
    review: ReturnType<typeof vi.fn>;
    assign: ReturnType<typeof vi.fn>;
    reviewers: ReturnType<typeof vi.fn>;
    events: ReturnType<typeof vi.fn>;
  };
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({ id: '7' }));
    api = {
      show: vi.fn(() => of(row())),
      review: vi.fn(() => throwError(() => ({ statusCode: 0, message: 'Network interrupted' }))),
      assign: vi.fn(() => throwError(() => ({ statusCode: 0 }))),
      reviewers: vi.fn(() => of([])),
      events: vi.fn(() => of({ items: [], next_before_id: null })),
    };
    await TestBed.configureTestingModule({
      imports: [OperationsCaseDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: OperationsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: params, snapshot: { paramMap: params.value } },
        },
      ],
    })
      .overrideComponent(OperationsCaseDetailComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    component = TestBed.createComponent(OperationsCaseDetailComponent).componentInstance;
  });
  it('never issues a default warning; retry retains the same receipt until the payload changes', () => {
    component.message = 'Evidence reviewed carefully';
    component.review();
    expect(api.review).not.toHaveBeenCalled();
    component.outcome = ServiceCaseStatus.RESOLVED;
    component.review();
    component.review();
    const first = api.review.mock.calls[0]![1];
    expect(api.review.mock.calls[1]![1].idempotency_key).toBe(first.idempotency_key);
    expect(first.outcome).toBe(ServiceCaseStatus.RESOLVED);
    expect(component.message).toBe('Evidence reviewed carefully');
    component.message += ' with a correction';
    component.review();
    expect(api.review.mock.calls[2]![1].idempotency_key).not.toBe(first.idempotency_key);
  });
  it('retains review and assignment drafts after a conflict refresh', () => {
    component.message = 'Keep this review explanation';
    component.ownerId = 8;
    component.dueDate = '2026-12-01';
    component.dueTime = '14:30';
    component.dueChanged = true;
    component.outcome = ServiceCaseStatus.DISMISSED;
    api.review.mockReturnValue(
      throwError(() => ({ statusCode: 409, message: 'Revision changed' })),
    );
    component.review();
    expect(component.conflict()).toBe(true);
    api.show.mockReturnValue(of(row({ revision: 6 })));
    component.reload();
    expect(component.record()?.revision).toBe(6);
    expect(component.message).toBe('Keep this review explanation');
    expect(component.ownerId).toBe(8);
    expect(component.dueDate).toBe('2026-12-01');
    expect(component.outcome).toBe(ServiceCaseStatus.DISMISSED);
  });
  it('omits an unchanged exact deadline, rejects incomplete date/time, and allows explicit clearing', () => {
    component.message = 'Reassign to the on-duty reviewer';
    component.ownerId = 8;
    component.assign();
    expect(api.assign.mock.calls[0]![1]).not.toHaveProperty('due_at');
    component.dueChanged = true;
    component.dueDate = '';
    component.assign();
    expect(api.assign).toHaveBeenCalledTimes(1);
    component.dueTime = '';
    component.assign();
    expect(api.assign.mock.calls[1]![1].due_at).toBeNull();
  });
  it('does not assign closed cases and blocks leaving while a request is pending', () => {
    api.show.mockReturnValue(of(row({ status: ServiceCaseStatus.RESOLVED })));
    component.reload();
    component.message = 'Review the submitted evidence';
    component.assign();
    expect(api.assign).not.toHaveBeenCalled();
    api.show.mockReturnValue(of(row()));
    component.reload();
    component.outcome = ServiceCaseStatus.DISMISSED;
    api.review.mockReturnValue(new Subject());
    component.review();
    expect(component.busy()).toBe(true);
    expect(component.hasUnsavedChanges()).toBe(true);
    component.discard();
    expect(component.message).toBe('Review the submitted evidence');
  });
  it('ignores a reviewer response belonging to the previous case', () => {
    const old = new Subject<{ id: number; name: string }[]>();
    api.reviewers.mockReturnValue(old);
    component.loadReviewers();
    api.show.mockReturnValue(of(row({ id: 8, tenant_id: 6 })));
    params.next(convertToParamMap({ id: '8' }));
    old.next([{ id: 4, name: 'Wrong store reviewer' }]);
    expect(component.reviewers()).toEqual([]);
    expect(component.reviewersLoading()).toBe(false);
  });
  it('bridges a history window gap and merges older events without duplicates', () => {
    api.show.mockReturnValue(of(row({ events: [event(5)], history_before_id: null })));
    component.reload();
    api.show.mockReturnValue(
      of(row({ revision: 150, events: [event(149), event(150)], history_before_id: 149 })),
    );
    component.reload();
    expect(component.historyBefore()).toBe(149);
    api.events.mockReturnValue(of({ items: [event(5), event(6)], next_before_id: null }));
    component.olderEvents();
    expect(api.events).toHaveBeenCalledWith(7, 149);
    expect(component.history().map((e) => e.id)).toEqual([5, 6, 149, 150]);
  });
  it('links only resolved human actors using their correct guard type', () => {
    expect(component.actor(event(1))).toEqual({
      id: 9,
      name: 'Vendor Reviewer',
      type: 'vendor_admin',
    });
    expect(component.actor({ ...event(1), actor_type: OperationsActorType.SYSTEM })).toBeNull();
    expect(component.actor({ ...event(1), actor_id: null, actor_name: null })).toBeNull();
  });
});
