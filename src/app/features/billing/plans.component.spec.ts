import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { Subject, of, throwError } from 'rxjs';
import { ToastService } from '@core/notifications/toast.service';
import { ApiError } from '@core/models/api-error.model';
import { BillingPage, BillingPlan, PackageFeature } from './billing.models';
import { BillingPlanQuery, CommercialApiService, PlanDraft } from './commercial-api.service';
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

const planPage = (items: BillingPlan[] = []): BillingPage<BillingPlan> => ({
  items,
  pagination: {
    current_page: 1, per_page: 20, last_page: 1, total: items.length,
    from: items.length ? 1 : null, to: items.length || null,
  },
});

describe('package publication mode', () => {
  let createPlan: ReturnType<typeof vi.fn>;
  const plans = vi.fn((_query?: BillingPlanQuery) => of(planPage()));
  let afterClosed$: Subject<boolean | undefined>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function makeEditor(): PlansComponent {
    return TestBed.runInInjectionContext(() => new PlansComponent());
  }

  beforeEach(() => {
    createPlan = vi.fn((_draft: PlanDraft) => of(commercial));
    afterClosed$ = new Subject();
    toast = { success: vi.fn(), error: vi.fn() };
    plans.mockReset().mockReturnValue(of(planPage()));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CommercialApiService,
          useValue: {
            plans,
            features: () => of([]),
            createPlan,
            retire: () => of(undefined),
          },
        },
        // save()/retire() are gated behind the shared confirm dialog.
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => afterClosed$ }) } },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it.each([true, false])('preserves the source mode (%s) when creating a version', (isTest) => {
    const editor = makeEditor();
    const source = { ...commercial, is_test: isTest, version: 2 };
    editor.newVersion(source);
    expect(editor.draft.isTest).toBe(isTest);
    expect(editor.draft.version).toBe(3);
    expect(editor.draft.price).toBe(source.price);
  });

  it('starts an independent package in test mode, including after editing a commercial version', () => {
    const editor = makeEditor();
    expect(editor.draft.isTest).toBe(true);
    editor.newVersion(commercial);
    editor.newVersion();
    expect(editor.draft.isTest).toBe(true);
  });

  it('copies the selected version grants and advances beyond all existing versions', () => {
    const editor = makeEditor();
    const source = { ...commercial, version: 2 };
    plans.mockReturnValueOnce(of(planPage([{ ...source, id: 12, version: 3 }])));
    editor.newVersion(source);
    expect(editor.draft.version).toBe(4);
    expect(editor.draft.featureKeys).toEqual([feature.key]);
    editor.toggleFeature('customer.wishlist.add', true);
    expect(source.feature_keys).toEqual([feature.key]);
  });

  it('starts a new package with an EMPTY currency — the operator must choose one', () => {
    const editor = makeEditor();
    expect(editor.draft.currency).toBe('');
    editor.newVersion(commercial);
    expect(editor.draft.currency).toBe(commercial.currency_code);
  });

  it('publishes only the reviewed snapshot after the immediate-publication confirmation', () => {
    const editor = makeEditor();
    plans.mockReturnValueOnce(of(planPage([{ ...commercial, id: 11, version: 2, is_test: true }])))
      .mockReturnValueOnce(of(planPage([commercial])));
    editor.catalog.set([feature]);

    editor.newVersion(commercial);
    editor.save();
    expect(createPlan).not.toHaveBeenCalled();

    editor.toggleFeature(feature.key, false);
    editor.reviewPublication();
    expect(editor.preview()?.previous?.id).toBe(commercial.id);
    expect(editor.preview()?.removed).toEqual([feature]);
    editor.draft.price = '799.00';

    // The dialog must resolve before anything is written…
    editor.save();
    expect(createPlan).not.toHaveBeenCalled();

    // …and confirming publishes immediately (is_published/is_active are forced).
    afterClosed$.next(true);
    expect(createPlan).toHaveBeenCalledWith(
      expect.objectContaining({ price: '499.00', version: 3, isTest: false, featureKeys: [] }),
    );
    expect(toast.success).toHaveBeenCalledWith('billingOps.publishSuccess');
    expect(editor.editing()).toBe(false);
  });

  it('keeps the review screen open with the 422 detail when the publication is refused', () => {
    const editor = makeEditor();
    const error: ApiError = {
      statusCode: 422,
      message: 'Validation failed',
      errors: { version: ['already exists'] },
    };
    createPlan.mockImplementation(() => throwError(() => error));
    editor.catalog.set([feature]);
    editor.newVersion(commercial);
    editor.reviewPublication();

    editor.save();
    afterClosed$.next(true);

    expect(editor.publishErrors()).toEqual(['already exists']);
    expect(editor.preview()).not.toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('plan retirement', () => {
  let retire: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<boolean | undefined>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function makeEditor(): PlansComponent {
    return TestBed.runInInjectionContext(() => new PlansComponent());
  }

  beforeEach(() => {
    retire = vi.fn(() => of(undefined));
    afterClosed$ = new Subject();
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CommercialApiService,
          useValue: {
            plans: () => of(planPage()),
            features: () => of([]),
            createPlan: () => of({}),
            retire,
          },
        },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => afterClosed$ }) } },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  /** Retiring cannot be undone from the UI — it must never be one click. */
  it('fires the irreversible retire only after an explicit confirmation', () => {
    const editor = makeEditor();

    editor.retire(commercial);
    expect(retire).not.toHaveBeenCalled();

    afterClosed$.next(true);
    expect(retire).toHaveBeenCalledWith(commercial.id);
    expect(toast.success).toHaveBeenCalledWith('billingOps.retireSuccess');
  });

  it('does nothing when the confirmation is dismissed', () => {
    const editor = makeEditor();

    editor.retire(commercial);
    afterClosed$.next(false);

    expect(retire).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('surfaces the refusal as the inline billing error instead of a toast', () => {
    const editor = makeEditor();
    retire.mockImplementation(() =>
      throwError(() => ({ statusCode: 422, message: 'refused' }) as ApiError),
    );

    editor.retire(commercial);
    afterClosed$.next(true);

    expect(editor.error()).toBe(true);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
