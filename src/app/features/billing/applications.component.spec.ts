import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ApplicationStatus } from '@domain/enums/application-status';
import { CommerceMode } from '@domain/enums/commerce-mode';
import { Subject, of, throwError } from 'rxjs';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { ApplicationsComponent } from './applications.component';
import { CommercialApiService, MerchantApplication } from './commercial-api.service';

const { SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, CHANGES_REQUESTED } = ApplicationStatus;
const application = (status: ApplicationStatus, reviewer_id: number | null = 1) =>
  ({
    id: 5,
    business_name: 'Store',
    reference: 'reference',
    owner_name: 'Owner',
    phone: '',
    email: null,
    requested_mode: CommerceMode.STORE,
    plan_id: 3,
    requested_offer: { plan_id: 3 },
    status,
    status_label: 'Status',
    reviewer_id,
    tenant_id: null,
    review_notes: null,
    revision: 14,
    created_at: '',
  }) satisfies MerchantApplication;

describe('Merchant applications', () => {
  let fixture: ComponentFixture<ApplicationsComponent>;
  let component: ApplicationsComponent;
  const api = {
    applications: vi.fn(),
    applicationOffers: vi.fn(),
    requestDocument: vi.fn(),
    documents: vi.fn(),
    claim: vi.fn(),
    requestChanges: vi.fn(),
    linkDuplicate: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    reviewHistory: vi.fn(),
  };
  const hasPermission = vi.fn();
  const button = (key: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (element) => element.textContent?.trim() === 'billingOps.' + key,
    );

  beforeEach(() => {
    vi.resetAllMocks();
    for (const mock of Object.values(api)) mock.mockReturnValue(of(undefined));
    hasPermission.mockReturnValue(true);
    api.applicationOffers.mockReturnValue(
      of({
        pagination: { current_page: 1, last_page: 1, per_page: 20, total: 1, from: 1, to: 1 },
        items: [
          { id: 3, name: 'Store', is_acquirable: true, price: '20.00', currency_code: 'EGP' },
        ],
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: CommercialApiService, useValue: api },
        { provide: SessionStore, useValue: { admin: () => ({ id: 1 }) } },
        { provide: PermissionService, useValue: { has: hasPermission } },
      ],
    });
    fixture = TestBed.createComponent(ApplicationsComponent);
    component = fixture.componentInstance;
  });

  it.each([
    { status: SUBMITTED, reviewer: null, decide: true, correct: true, link: true, request: false },
    { status: UNDER_REVIEW, reviewer: 1, decide: true, correct: true, link: true, request: true },
    {
      status: UNDER_REVIEW,
      reviewer: 2,
      decide: false,
      correct: false,
      link: false,
      request: false,
    },
    {
      status: CHANGES_REQUESTED,
      reviewer: 1,
      decide: false,
      correct: false,
      link: true,
      request: true,
    },
    { status: APPROVED, reviewer: 1, decide: true, correct: false, link: false, request: false },
    {
      status: REJECTED,
      reviewer: null,
      decide: false,
      correct: false,
      link: false,
      request: false,
    },
  ])('shows permitted actions for status $status and reviewer $reviewer', (row) => {
    component.select(application(row.status, row.reviewer));
    fixture.detectChanges();
    expect(!!button('approve')).toBe(row.decide);
    expect(!!button('reject')).toBe(row.decide);
    expect(!!button('requestChanges')).toBe(row.correct);
    expect(!!button('linkDuplicate')).toBe(row.link);
    expect(!!button('requestDocument')).toBe(row.request);
    expect(!!button('reviewDocuments')).toBe(row.reviewer === 1);
    expect(!!button('claimApplication')).toBe(row.status === SUBMITTED);
  });

  it('shows document errors without granting management access', () => {
    hasPermission.mockImplementation(
      (_role, permission) => permission === 'merchant-applications.documents',
    );
    api.requestDocument.mockReturnValue(throwError(() => ({ message: 'Unavailable type' })));
    component.select(application(CHANGES_REQUESTED));
    component.documentType = 'invalid type';
    fixture.detectChanges();
    expect(button('approve')).toBeUndefined();
    expect(button('linkDuplicate')).toBeUndefined();
    component.notes = 'Assessed duplicate store';
    component.requestChanges(true);
    expect(api.linkDuplicate).not.toHaveBeenCalled();
    expect(button('requestDocument')?.disabled).toBe(true);
    component.documentAction('request');
    expect(api.requestDocument).not.toHaveBeenCalled();
    component.documentType = 'trade-license';
    component.documentAction('request');
    fixture.detectChanges();
    expect(api.requestDocument).toHaveBeenCalledWith(5, 'trade-license');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Unavailable type',
    );
  });

  it('refuses calls on another reviewer’s application even before the next render', () => {
    component.select(application(UNDER_REVIEW, 2));
    component.notes = 'Reviewed the business';
    component.documentType = 'trade-license';
    component.documentAction('request');
    component.review(false);
    component.requestChanges();
    component.claim();
    expect(api.requestDocument).not.toHaveBeenCalled();
    expect(api.reject).not.toHaveBeenCalled();
    expect(api.requestChanges).not.toHaveBeenCalled();
    expect(api.claim).not.toHaveBeenCalled();
  });

  it('does not send a decision without a valid revision', () => {
    component.select({ ...application(SUBMITTED), revision: 0 });
    component.notes = 'Reached a decision';
    component.review(false);
    component.review(true);
    expect(api.reject).not.toHaveBeenCalled();
    expect(api.approve).not.toHaveBeenCalled();
  });

  it('validates the separate approval and override limits before posting a decision', () => {
    component.select(application(UNDER_REVIEW));
    component.notes = 'n'.repeat(1401);
    component.review(true);
    expect(api.approve).not.toHaveBeenCalled();
    component.notes = 'n'.repeat(1400);
    for (const invalid of [' short ', 'o'.repeat(501)]) {
      component.duplicateOverride = invalid;
      component.review(true);
    }
    expect(api.approve).not.toHaveBeenCalled();
    component.duplicateOverride = ' 1234567890 ';
    component.review(true);
    expect(api.approve).toHaveBeenCalledWith(5, 3, 'n'.repeat(1400), 14, '1234567890');
  });

  it('passes the revision for rejection, closes the stale selection and refreshes after conflict', () => {
    api.reject.mockReturnValue(
      throwError(() => ({
        statusCode: 422,
        errors: { revision: ['Review changed'] },
      })),
    );
    component.select(application(UNDER_REVIEW));
    component.notes = 'n'.repeat(2000);
    component.review(false);
    expect(api.reject).toHaveBeenCalledWith(5, 'n'.repeat(2000), 14);
    expect(component.selected()).toBeNull();
    expect(api.applications).toHaveBeenCalledTimes(2);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Review changed',
    );
    component.review(false);
    expect(api.reject).toHaveBeenCalledTimes(1);
  });

  it('drops request text and pending history on reselection of a newer revision', () => {
    const history = new Subject<unknown[]>();
    api.reviewHistory.mockReturnValue(history);
    component.select(application(UNDER_REVIEW));
    component.documentType = 'trade-license';
    component.loadHistory();
    component.select({ ...application(UNDER_REVIEW), revision: 15 });
    history.next([{ revision: 14 }]);
    expect(component.history()).toEqual([]);
    expect(component.documentType).toBe('');
  });
});
