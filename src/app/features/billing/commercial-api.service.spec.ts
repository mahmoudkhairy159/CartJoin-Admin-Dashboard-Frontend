import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../testing/api-url';
import { CommercialApiService, PlanDraft } from './commercial-api.service';
describe('Commercial operations contract', () => {
  let api: CommercialApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CommercialApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it.each([
    { isTest: true, flag: 1 },
    { isTest: false, flag: 0 },
  ])('publishes the selected package mode (is_test: $flag)', ({ isTest, flag }) => {
    const draft: PlanDraft = {
      slug: 'store',
      version: 2,
      nameEn: 'Store',
      nameAr: 'متجر',
      descriptionEn: 'Independent shop',
      descriptionAr: 'متجر مستقل',
      price: '100.00',
      currency: 'egp',
      cycle: 1,
      trial: 14,
      grace: 7,
      maxProducts: 100,
      maxVendors: 10,
      maxStaff: 2,
      marketplace: false,
      isTest,
      featureKeys: flag === 1 ? [] : ['customer.wishlist.add'],
    };
    api.createPlan(draft).subscribe();
    const r = http.expectOne(apiUrl('/subscription-plans'));
    expect(r.request.body).toMatchObject({
      version: 2,
      currency_code: 'EGP',
      max_vendors: 0,
      is_test: flag,
      is_active: 1,
      is_published: 1,
      feature_keys: draft.featureKeys,
      en: { name: 'Store' },
      ar: { name: 'متجر' },
    });
    expect(r.request.body).not.toHaveProperty('tenant_id');
    r.flush({ data: null, success: true, statusCode: 201 });
  });
  it('keeps populated application rows after the shared pagination normalizer', () => {
    api
      .applications()
      .subscribe((result) =>
        expect(result?.items).toEqual([{ id: 5, business_name: 'Demo store' }]),
      );
    const r = http.expectOne((x) => x.url === apiUrl('/merchant-applications'));
    r.flush({
      data: {
        data: [{ id: 5, business_name: 'Demo store' }],
        pagination: { total: 1, current_page: 1, last_page: 1, per_page: 20 },
      },
      success: true,
      statusCode: 200,
    });
  });
  it('omits unset plan filters while preserving explicit false', () => {
    api.applicationOffers({ marketplace_enabled: undefined, acquirable: true }).subscribe();
    const offers = http.expectOne(
      (request) => request.url === apiUrl('/merchant-applications/offers'),
    );
    expect(offers.request.params.has('marketplace_enabled')).toBe(false);
    expect(offers.request.params.get('acquirable')).toBe('true');
    offers.flush({ data: null, success: true, statusCode: 200 });
    api.plans({ marketplace_enabled: false, search: undefined }).subscribe();
    const plans = http.expectOne((request) => request.url === apiUrl('/subscription-plans'));
    expect(plans.request.params.get('marketplace_enabled')).toBe('false');
    expect(plans.request.params.has('search')).toBe(false);
    plans.flush({ data: null, success: true, statusCode: 200 });
  });
  it('sends the reviewed revision with rejection', () => {
    api.reject(5, 'Application declined', 11).subscribe();
    const r = http.expectOne(apiUrl('/merchant-applications/5/reject'));
    expect(r.request.body).toEqual({ revision: 11, review_notes: 'Application declined' });
    r.flush({ data: null, success: true, statusCode: 200 });
  });
  it('requires an explicit package, reviewed revision and retained notes for activation', () => {
    api.approve(5, 3, 'Business review complete', 14).subscribe();
    const r = http.expectOne(apiUrl('/merchant-applications/5/approve'));
    expect(r.request.body).toEqual({
      plan_id: 3,
      revision: 14,
      review_notes: 'Business review complete',
    });
    r.flush({ data: null, success: true, statusCode: 200 });
  });
});
