import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { Administrator } from '@domain/models/admin.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { OperationsApiService } from './operations-api.service';
import { ReconciliationDetailComponent } from './reconciliation-detail.component';
import { ReconciliationCase, ReconciliationSelection } from './reconciliation.models';

const selection: ReconciliationSelection = {
  queue: 'refund-reconciliation',
  id: '5c2aadce-1725-4db4-8051-eefc1802d888',
  tenantId: 3,
};
const item: ReconciliationCase = {
  id: selection.id,
  tenant_id: selection.tenantId,
  kind: 'refund_dispatch_unknown',
  state: 'needs_review',
  reason: 'refund_leg_unverified',
  owner_id: null,
  invoice_id: null,
  order_id: null,
  refund_id: 30,
  payment_id: null,
  payment_event_id: null,
  amount: '32.10',
  currency_id: 5,
  currency_code: 'EGP',
  provider: 'paymob',
  revision: 4,
  opened_at: '2026-11-19T09:00:00Z',
  due_at: null,
  resolved_at: null,
  actions: [],
  events: [],
};

describe('Admin reconciliation case history', () => {
  let fixture: ComponentFixture<ReconciliationDetailComponent>;
  const api = { reconciliationDetail: vi.fn() };

  beforeEach(async () => {
    api.reconciliationDetail.mockReset().mockReturnValue(of(item));
    await TestBed.configureTestingModule({
      imports: [ReconciliationDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: OperationsApiService, useValue: api },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReconciliationDetailComponent);
    fixture.componentRef.setInput('selection', selection);
  });

  it('renders an empty history and gates source links separately from case access', () => {
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('operations.finance.emptyHistory');
    expect(host.textContent).toContain('32.10 EGP');
    expect(host.querySelector('a[href="/refunds/30"]')).toBeNull();

    TestBed.inject(SessionStore).setAdmin({
      role: {
        permission_type: RolePermissionType.CUSTOM,
        permissions: ['refund-reconciliation.show', 'refunds.show'],
      },
    } as Administrator);
    fixture.detectChanges();
    expect(host.querySelector('a[href="/refunds/30"]')?.textContent).toContain('#30');
  });

  it('renders only safe history fields and offers no finance commands', () => {
    api.reconciliationDetail.mockReturnValue(
      of({
        ...item,
        actions: ['assign', 'replace-failed-leg'],
        raw_payload: 'private provider payload',
        events: [
          {
            id: 4,
            type: 'check_requested',
            reason: 'provider_evidence_unavailable',
            actor_id: null,
            created_at: '2026-11-19T10:00:00Z',
            proof_storage_key: 'private-proof-object-key',
          },
        ],
      }),
    );
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('check_requested');
    expect(host.textContent).not.toContain('private provider payload');
    expect(host.textContent).not.toContain('private-proof-object-key');
    expect(
      Array.from(host.querySelectorAll('button'), (button) => button.textContent?.trim()),
    ).toEqual(['operations.refreshCase', 'operations.finance.close']);
  });

  it('keeps scoped detail during refresh and replaces it with a skeleton when the tenant changes', () => {
    const initial = new Subject<ReconciliationCase>();
    api.reconciliationDetail.mockReturnValueOnce(initial);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('cj-skeleton')).not.toBeNull();

    initial.next(item);
    fixture.detectChanges();
    const refresh = new Subject<ReconciliationCase>();
    api.reconciliationDetail.mockReturnValueOnce(refresh);
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(host.querySelector('cj-skeleton')).toBeNull();
    expect(host.textContent).toContain('32.10 EGP');

    const otherTenant = new Subject<ReconciliationCase>();
    api.reconciliationDetail.mockReturnValueOnce(otherTenant);
    fixture.componentRef.setInput('selection', { ...selection, tenantId: 9 });
    fixture.detectChanges();
    expect(host.querySelector('cj-skeleton')).not.toBeNull();
    expect(host.textContent).not.toContain('32.10 EGP');

    refresh.next(item);
    otherTenant.next({ ...item, tenant_id: 9, amount: '18.00' });
    fixture.detectChanges();
    expect(host.querySelector('cj-skeleton')).toBeNull();
    expect(host.textContent).toContain('18.00 EGP');
  });
});
