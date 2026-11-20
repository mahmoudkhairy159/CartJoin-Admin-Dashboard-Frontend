import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { NgForm } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { Subject, of, throwError } from 'rxjs';
import { ToastService } from '@core/notifications/toast.service';
import { ApiError } from '@core/models/api-error.model';
import { provideTranslateStub } from '../../../testing/translate.stub';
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
    current_page: 1,
    per_page: 20,
    last_page: 1,
    total: items.length,
    from: items.length ? 1 : null,
    to: items.length || null,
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
        // save()/retire() are gated behind the shared confirm dialog. Each
        // open gets its OWN closed-subject so two sequential attempts (an
        // in-flight write followed by a retry) never cross-talk through a
        // shared multicast subject.
        {
          provide: MatDialog,
          useValue: {
            open: () => ({
              afterClosed: () => (afterClosed$ = new Subject<boolean | undefined>()),
            }),
          },
        },
        { provide: ToastService, useValue: toast },
        provideTranslateStub(),
        provideNoopAnimations(),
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
    plans
      .mockReturnValueOnce(of(planPage([{ ...commercial, id: 11, version: 2, is_test: true }])))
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

  /** `busy` must gate the buttons — a double click must not publish twice. */
  it('ignores a second publication click while the first write is in flight', () => {
    const editor = makeEditor();
    const inFlight = new Subject<BillingPlan>();
    createPlan.mockImplementation(() => inFlight.asObservable());
    editor.catalog.set([feature]);
    editor.newVersion(commercial);
    editor.reviewPublication();

    editor.save();
    afterClosed$.next(true);
    expect(createPlan).toHaveBeenCalledTimes(1);
    expect(editor.busy()).toBe(true);

    editor.save();
    expect(createPlan).toHaveBeenCalledTimes(1);
    expect(editor.busy()).toBe(true);

    inFlight.next(commercial);
    inFlight.complete();
    expect(editor.busy()).toBe(false);
    expect(editor.preview()).toBeNull();
    expect(editor.editing()).toBe(false);
  });

  /** A retry must start from a clean slate, not inherit the last refusal. */
  it('clears the previous refusal before a retry attempt', () => {
    const editor = makeEditor();
    const error: ApiError = {
      statusCode: 422,
      message: 'Validation failed',
      errors: { version: ['already exists'] },
    };
    createPlan.mockImplementationOnce(() => throwError(() => error));
    createPlan.mockImplementationOnce(() => of(commercial));
    editor.catalog.set([feature]);
    editor.newVersion(commercial);
    editor.reviewPublication();

    editor.save();
    afterClosed$.next(true);
    expect(editor.publishErrors()).toEqual(['already exists']);

    editor.save();
    // Cleared the moment the retry attempt begins, before the dialog resolves.
    expect(editor.error()).toBe(false);
    expect(editor.publishErrors()).toEqual([]);

    afterClosed$.next(true);
    expect(createPlan).toHaveBeenCalledTimes(2);
    expect(editor.publishErrors()).toEqual([]);
    expect(editor.error()).toBe(false);
    expect(editor.preview()).toBeNull();
    expect(editor.editing()).toBe(false);
  });

  /** The currency input is required AND three letters (brief item 6). */
  it('rejects the publish form while the currency is empty or not a 3-letter code', async () => {
    const fixture = TestBed.createComponent(PlansComponent);
    const editor = fixture.componentInstance;
    editor.catalog.set([feature]);
    editor.newVersion(commercial);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const form = fixture.debugElement.query(By.css('form')).injector.get(NgForm);
    const input = fixture.debugElement.query(By.css('input[name="currency"]'));
    expect(input).toBeTruthy();
    const setCurrency = (value: string) => {
      input.nativeElement.value = value;
      input.nativeElement.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    setCurrency('');
    expect(form.control.get('currency')?.errors?.['required']).toBeTruthy();
    expect(form.invalid).toBe(true);

    setCurrency('12');
    expect(form.control.get('currency')?.errors?.['pattern']).toBeTruthy();
    expect(form.invalid).toBe(true);

    setCurrency('EGP');
    expect(form.control.get('currency')?.errors).toBeNull();
    expect(form.valid).toBe(true);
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
        {
          provide: MatDialog,
          useValue: {
            open: () => ({
              afterClosed: () => (afterClosed$ = new Subject<boolean | undefined>()),
            }),
          },
        },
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
    expect(editor.busy()).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  /** Same double-click protection as save(): one in-flight write at a time. */
  it('ignores a second retire click while the first write is in flight', () => {
    const editor = makeEditor();
    const inFlight = new Subject<void>();
    retire.mockImplementation(() => inFlight.asObservable());

    editor.retire(commercial);
    afterClosed$.next(true);
    expect(retire).toHaveBeenCalledTimes(1);
    expect(editor.busy()).toBe(true);

    editor.retire(commercial);
    expect(retire).toHaveBeenCalledTimes(1);

    inFlight.next(undefined);
    inFlight.complete();
    expect(editor.busy()).toBe(false);
  });
});
