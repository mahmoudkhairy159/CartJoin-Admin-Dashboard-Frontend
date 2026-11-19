import { TestBed } from '@angular/core/testing';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { of } from 'rxjs';
import { BillingPlan, PackageFeature } from './billing.models';
import { CommercialApiService, PlanDraft } from './commercial-api.service';
import { PlansComponent } from './plans.component';

const feature: PackageFeature = {
  key: 'tenant.catalog.import',
  audience: 'tenant',
  label: 'Catalog import',
  description: 'Import a catalog spreadsheet.',
};
const commercial: BillingPlan = {
  id: 10,
  slug: 'store-monthly',
  version: 1,
  name: 'Store',
  description: null,
  price: '499.00',
  currency_code: 'EGP',
  billing_cycle: BillingCycle.MONTHLY,
  trial_days: 14,
  grace_days: 7,
  max_products: 500,
  max_vendors: 0,
  max_staff: 3,
  marketplace_enabled: false,
  is_test: false,
  is_published: true,
  is_active: true,
  feature_keys: [feature.key],
  translations: {},
};

describe('package publication mode', () => {
  const createPlan = vi.fn((_draft: PlanDraft) => of(commercial));

  beforeEach(() => {
    createPlan.mockClear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CommercialApiService,
          useValue: {
            plans: () => of([]),
            features: () => of([]),
            createPlan,
          },
        },
      ],
    });
  });

  it.each([true, false])('preserves the source mode (%s) when creating a version', (isTest) => {
    const editor = TestBed.runInInjectionContext(() => new PlansComponent());
    const source = { ...commercial, is_test: isTest, version: 2 };
    editor.newVersion(source);
    expect(editor.draft.isTest).toBe(isTest);
    expect(editor.draft.version).toBe(3);
    expect(editor.draft.price).toBe(source.price);
  });

  it('starts an independent package in test mode, including after editing a commercial version', () => {
    const editor = TestBed.runInInjectionContext(() => new PlansComponent());
    expect(editor.draft.isTest).toBe(true);
    editor.newVersion(commercial);
    editor.newVersion();
    expect(editor.draft.isTest).toBe(true);
  });

  it('copies the selected version grants and advances beyond all existing versions', () => {
    const editor = TestBed.runInInjectionContext(() => new PlansComponent());
    const source = { ...commercial, version: 2 };
    editor.plans.set([source, { ...source, id: 12, version: 3 }]);
    editor.newVersion(source);
    expect(editor.draft.version).toBe(4);
    expect(editor.draft.featureKeys).toEqual([feature.key]);
    editor.toggleFeature('customer.wishlist.add', true);
    expect(source.feature_keys).toEqual([feature.key]);
  });

  it('publishes only the reviewed snapshot and compares against its own offer type', () => {
    const editor = TestBed.runInInjectionContext(() => new PlansComponent());
    editor.plans.set([
      { ...commercial, id: 11, version: 2, is_test: true, feature_keys: [] },
      commercial,
    ]);
    editor.catalog.set([feature]);

    editor.newVersion(commercial);
    editor.save();
    expect(createPlan).not.toHaveBeenCalled();

    editor.toggleFeature(feature.key, false);
    editor.reviewPublication();
    expect(editor.preview()?.previous?.id).toBe(commercial.id);
    expect(editor.preview()?.removed).toEqual([feature]);
    expect(createPlan).not.toHaveBeenCalled();

    editor.draft.price = '799.00';
    editor.save();

    expect(createPlan).toHaveBeenCalledWith(
      expect.objectContaining({ price: '499.00', version: 3, isTest: false, featureKeys: [] }),
    );
  });
});
