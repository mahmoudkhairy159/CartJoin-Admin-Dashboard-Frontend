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
  it('requires an explicit package and retained reviewer notes for assisted activation', () => {
    api.approve(5, 3, 'Business review complete').subscribe();
    const r = http.expectOne(apiUrl('/merchant-applications/5/approve'));
    expect(r.request.body).toEqual({ plan_id: 3, review_notes: 'Business review complete' });
    r.flush({ data: null, success: true, statusCode: 200 });
  });
});
