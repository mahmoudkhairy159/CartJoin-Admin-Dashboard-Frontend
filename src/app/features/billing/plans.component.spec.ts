import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { BillingPlan } from './billing.models';
import { CommercialApiService } from './commercial-api.service';
import { PlansComponent } from './plans.component';

describe('package publication mode', () => {
  const published: BillingPlan = {
    id: 7,
    slug: 'open-shop',
    version: 2,
    name: 'Open shop',
    description: null,
    price: '100.00',
    currency_code: 'EGP',
    billing_cycle: 1,
    trial_days: 7,
    grace_days: 3,
    max_products: 50,
    max_vendors: 0,
    max_staff: 4,
    marketplace_enabled: false,
    is_published: true,
    is_active: true,
    is_test: false,
    translations: {},
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CommercialApiService,
          useValue: { plans: () => of([]), features: () => of([]) },
        },
      ],
    });
  });

  it.each([true, false])('preserves the source mode (%s) when creating a version', (isTest) => {
    const page = TestBed.runInInjectionContext(() => new PlansComponent());
    page.newVersion({ ...published, is_test: isTest });
    expect(page.draft.isTest).toBe(isTest);
    expect(page.draft.version).toBe(3);
    expect(page.draft.price).toBe(published.price);
  });

  it('starts an independent package in test mode, including after editing a commercial version', () => {
    const page = TestBed.runInInjectionContext(() => new PlansComponent());
    expect(page.draft.isTest).toBe(true);
    page.newVersion(published);
    page.newVersion();
    expect(page.draft.isTest).toBe(true);
  });

  it('copies the selected version grants and advances beyond all existing versions', () => {
    const page = TestBed.runInInjectionContext(() => new PlansComponent());
    const source = { ...published, feature_keys: ['tenant.catalog.import'] };
    page.plans.set([source, { ...source, id: 8, version: 3 }]);
    page.newVersion(source);
    expect(page.draft.version).toBe(4);
    expect(page.draft.featureKeys).toEqual(['tenant.catalog.import']);
    page.toggleFeature('customer.wishlist.add', true);
    expect(source.feature_keys).toEqual(['tenant.catalog.import']);
  });
});
