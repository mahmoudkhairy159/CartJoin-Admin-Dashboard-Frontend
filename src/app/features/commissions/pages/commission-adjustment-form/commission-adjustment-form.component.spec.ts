import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendorsApiService } from '@features/tenant-vendors/services/tenant-vendors-api.service';
import { TENANT_VENDOR_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { signInWith } from '../../../../../testing/session.stub';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionAdjustment } from '@domain/models/commission.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { OrdersApiService } from '@features/orders/services/orders-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { CommissionAdjustmentFormComponent } from './commission-adjustment-form.component';

describe('CommissionAdjustmentFormComponent', () => {
  let fixture: ComponentFixture<CommissionAdjustmentFormComponent>;
  let api: {
    createAdjustment: ReturnType<typeof vi.fn>;
    findAdjustmentByIdempotencyKey: ReturnType<typeof vi.fn>;
    commissionDropdown: ReturnType<typeof vi.fn>;
  };
  let ordersApi: {
    orderDropdown: ReturnType<typeof vi.fn>;
    orderItemDropdown: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let confirmResult: Subject<boolean | undefined>;
  let router: Router;

  async function configure(query: Record<string, string> = {}) {
    const queryParamMap = convertToParamMap(query);
    confirmResult = new Subject<boolean | undefined>();
    api = {
      createAdjustment: vi.fn(() => of(createdRow())),
      findAdjustmentByIdempotencyKey: vi.fn(() => of(undefined)),
      commissionDropdown: vi.fn(() =>
        of(dropdown([{ id: 91, name: '#91 · 001-202601-00042 · item #5570 · 25.00 EGP' }])),
      ),
    };
    ordersApi = {
      orderDropdown: vi.fn(() =>
        of(dropdown([{ id: 1201, name: '001-202601-00042 — 250.00 EGP' }])),
      ),
      orderItemDropdown: vi.fn(() =>
        of(dropdown([{ id: 5570, name: 'Blue Mug · Large · SKU SKU-1 · ×3' }])),
      ),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => confirmResult.asObservable() })) };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [CommissionAdjustmentFormComponent],
      providers: [
        {
          provide: TenantVendorsApiService,
          useValue: {
            list: vi.fn(() =>
              of({
                items: [{ vendor_id: 42, vendor: { name: 'Nile Traders', logo_url: null } }],
                pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1 },
              }),
            ),
          },
        },
        {
          provide: CurrencyLookupService,
          useValue: {
            codes: () =>
              of(
                new Map([
                  [41, 'EGP'],
                  [1, 'USD'],
                  [2, 'EUR'],
                ]),
              ),
          },
        },
        // The success path navigates to the ledger; without a matching route the
        // real Router rejects with NG04002 outside the assertion's reach.
        provideRouter([{ path: 'commission-adjustments', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CommissionsApiService, useValue: api },
        { provide: OrdersApiService, useValue: ordersApi },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 4, name: 'Acme Retail' }])) },
        },
        {
          provide: VendorsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 42, name: 'Nile Traders' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 1, name: 'Egyptian Pound' }])) },
        },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: toast },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap }, queryParamMap: of(queryParamMap) },
        },
      ],
    }).compileComponents();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function submitButton(): HTMLButtonElement {
    return host().querySelector('[data-testid="commission-adjustment-submit"]')!;
  }

  function fillValidForm(overrides: Record<string, unknown> = {}): void {
    fixture.componentInstance.form.patchValue({
      tenant_id: 4,
      vendor_id: 42,
      currency_id: 1,
      type: CommissionAdjustmentType.GOODWILL,
      amount: '-25.00',
      reason: 'Goodwill credit for late delivery',
      ...overrides,
    });
    fixture.componentInstance.form.markAsDirty();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await configure();
    fixture = TestBed.createComponent(CommissionAdjustmentFormComponent);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  /**
   * Constraint 7: `Rule::in(array_diff(getValues(), systemOnly()))` leaves
   * 3 correction / 4 goodwill / 5 manual. Refund (1) and return (2) belong to
   * the clawback pipeline and are rejected server-side.
   */
  it('uses the verified tenant-vendor list when the operator can read associations', async () => {
    signInWith([TENANT_VENDOR_PERMISSIONS.show]);
    fixture.componentInstance.form.controls.tenant_id.setValue(4);
    const source = TestBed.inject(TenantVendorsApiService);
    let names: string[] = [];
    fixture.componentInstance
      .vendorSource({ search: 'Nile', per_page: 25 })
      .subscribe((page) => (names = page?.items.map((row) => row.name) ?? []));
    expect(source.list).toHaveBeenCalledWith({
      tenantId: 4,
      status: TenantVendorStatus.APPROVED,
      search: 'Nile',
      per_page: 25,
      page: undefined,
    });
    expect(names).toEqual(['Nile Traders']);
  });

  it('offers only correction, goodwill and manual as adjustment types', () => {
    expect(fixture.componentInstance.typeOptions().map((option) => option.value)).toEqual([
      CommissionAdjustmentType.CORRECTION,
      CommissionAdjustmentType.GOODWILL,
      CommissionAdjustmentType.MANUAL,
    ]);
    expect(fixture.componentInstance.typeOptions()).toHaveLength(3);
  });

  /** Constraint 14: never `<input type="number">` for a decimal money string. */
  it('renders the amount as a text money input, never a number input', () => {
    const moneyInput = host().querySelector('app-money-input input') as HTMLInputElement;
    expect(moneyInput).not.toBeNull();
    expect(moneyInput.getAttribute('type')).toBe('text');
    expect(moneyInput.getAttribute('dir')).toBe('ltr');
  });

  it('rejects a malformed or zero amount client-side before any request', () => {
    fillValidForm({ amount: '2.5e1' });
    expect(fixture.componentInstance.form.controls.amount.hasError('moneyFormat')).toBe(true);

    fillValidForm({ amount: '-0.00' });
    expect(fixture.componentInstance.form.controls.amount.hasError('moneyZero')).toBe(true);

    fixture.componentInstance.submit();
    expect(dialog.open).not.toHaveBeenCalled();
    expect(api.createAdjustment).not.toHaveBeenCalled();
  });

  /** `reason` is `nullable` in the rules array but the after-validator demands it. */
  it('marks reason required for every admin-allowed type', () => {
    fillValidForm({ reason: '' });
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.reason.hasError('required')).toBe(true);
    expect(dialog.open).not.toHaveBeenCalled();
  });

  it('surfaces the sign meaning of the typed amount', () => {
    fillValidForm({ amount: '-25.00' });
    expect(fixture.componentInstance.amountSign()).toBe('debit');
    expect(host().querySelector('app-money-input mat-hint')?.textContent).toContain(
      'commissions.adjustments.form.sign.debit',
    );

    fillValidForm({ amount: '25.00' });
    expect(fixture.componentInstance.amountSign()).toBe('credit');
  });

  it('prefills the scope handed over from a commission detail page and stays pristine', async () => {
    TestBed.resetTestingModule();
    await configure({
      tenantId: '4',
      vendorId: '42',
      currencyId: '1',
      orderItemCommissionId: '91',
    });
    fixture = TestBed.createComponent(CommissionAdjustmentFormComponent);
    fixture.detectChanges();

    const value = fixture.componentInstance.form.getRawValue();
    expect(value.tenant_id).toBe(4);
    expect(value.vendor_id).toBe(42);
    expect(value.currency_id).toBe(1);
    expect(value.order_item_commission_id).toBe(91);
    expect(fixture.componentInstance.form.pristine).toBe(true);
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  /**
   * The seeded commission id is only resolvable to a label by a feed already
   * narrowed to its tenant, vendor and currency — an unscoped commission feed
   * would miss it and the picker would render a bare `#91`. So the scope has to
   * be in place by the time the commission picker asks for options.
   */
  it('scopes the commission feed by the seeded tenant, vendor and currency', async () => {
    TestBed.resetTestingModule();
    await configure({
      tenantId: '4',
      vendorId: '42',
      currencyId: '1',
      orderItemCommissionId: '91',
    });
    fixture = TestBed.createComponent(CommissionAdjustmentFormComponent);
    fixture.detectChanges();

    expect(api.commissionDropdown).toHaveBeenCalled();
    for (const call of api.commissionDropdown.mock.calls) {
      expect(call[0]).toMatchObject({ tenantId: 4, vendorId: 42, currencyId: 1 });
    }
  });

  describe('the link pickers', () => {
    /**
     * A numeric id box cannot express any of the cross-field rules the server
     * enforces, and every one of those rules reports under the literal key
     * `commission`, which maps onto no control.
     */
    it('renders all three links as entity pickers, never as number inputs', () => {
      for (const testId of [
        'commission-adjustment-commission-picker',
        'commission-adjustment-order-picker',
        'commission-adjustment-order-item-picker',
      ]) {
        const wrapper = host().querySelector(`[data-testid="${testId}"]`);
        expect(wrapper, testId).not.toBeNull();
        expect(wrapper?.querySelector('app-entity-select'), testId).not.toBeNull();
        expect(wrapper?.querySelector('input[type="number"]'), testId).toBeNull();
      }
    });

    it('asks for no commissions until tenant, vendor and currency are all chosen', () => {
      expect(fixture.componentInstance.commissionScopeReady()).toBe(false);
      expect(api.commissionDropdown).not.toHaveBeenCalled();
      expect(
        host().querySelector('[data-testid="commission-adjustment-scope-hint"]'),
      ).not.toBeNull();

      fillValidForm();

      expect(fixture.componentInstance.commissionScopeReady()).toBe(true);
    });

    it('never calls the order-item feed without an order id', () => {
      fillValidForm();
      expect(ordersApi.orderItemDropdown).not.toHaveBeenCalled();
      expect(fixture.componentInstance.form.controls.order_item_id.disabled).toBe(true);

      fixture.componentInstance.form.controls.order_id.setValue(1201);
      fixture.detectChanges();

      expect(fixture.componentInstance.form.controls.order_item_id.enabled).toBe(true);
      expect(ordersApi.orderItemDropdown).toHaveBeenCalled();
      for (const call of ordersApi.orderItemDropdown.mock.calls) {
        expect(call[0]).toMatchObject({ orderId: 1201 });
      }
    });

    it('scopes the order feed by tenant, vendor and currency', () => {
      fillValidForm();
      ordersApi.orderDropdown.mockClear();

      fixture.componentInstance.form.controls.tenant_id.setValue(9);
      fixture.componentInstance.form.controls.vendor_id.setValue(42);
      fixture.componentInstance.form.controls.currency_id.setValue(12);
      fixture.detectChanges();

      expect(ordersApi.orderDropdown).toHaveBeenCalled();
      for (const call of ordersApi.orderDropdown.mock.calls) {
        expect(call[0]).toMatchObject({ tenantId: 9, vendorId: 42, currencyId: 12 });
      }
    });

    /** A vendor, order or commission from the previous tenant is a domain 422. */
    it('clears every dependent link when the tenant changes', () => {
      fillValidForm();
      const controls = fixture.componentInstance.form.controls;
      controls.order_id.setValue(1201);
      controls.order_item_id.setValue(5570);

      controls.tenant_id.setValue(9);
      fixture.detectChanges();

      expect(controls.vendor_id.value).toBeNull();
      expect(controls.order_id.value).toBeNull();
      expect(controls.order_item_id.value).toBeNull();
      expect(controls.order_item_commission_id.value).toBeNull();
    });

    it('clears the commission when the vendor or the currency changes', () => {
      const controls = fixture.componentInstance.form.controls;

      fillValidForm();
      controls.order_item_commission_id.setValue(91);
      controls.vendor_id.setValue(43);
      expect(controls.order_item_commission_id.value).toBeNull();

      fillValidForm();
      controls.order_item_commission_id.setValue(91);
      controls.currency_id.setValue(2);
      expect(controls.order_item_commission_id.value).toBeNull();
    });

    it('clears the order item when the order changes', () => {
      const controls = fixture.componentInstance.form.controls;
      fillValidForm();
      controls.order_id.setValue(1201);
      controls.order_item_id.setValue(5570);

      controls.order_id.setValue(1202);

      expect(controls.order_item_id.value).toBeNull();
    });

    /**
     * Constraint 13: the action overwrites `order_id`/`order_item_id` with the
     * linked commission's own. Freezing and clearing them keeps both out of the
     * payload, so the `for('order', …)` / `for('order_item', …)` mismatch 422s
     * become unreachable rather than merely unlikely.
     */
    it('clears and freezes both order links once a commission is picked', () => {
      const controls = fixture.componentInstance.form.controls;
      fillValidForm();
      controls.order_id.setValue(1201);
      controls.order_item_id.setValue(5570);

      controls.order_item_commission_id.setValue(91);
      fixture.detectChanges();

      expect(controls.order_id.disabled).toBe(true);
      expect(controls.order_item_id.disabled).toBe(true);
      // `getRawValue()` includes disabled controls — so they must be null, not
      // merely frozen, or the payload would still carry them.
      const raw = fixture.componentInstance.form.getRawValue();
      expect(raw.order_id).toBeNull();
      expect(raw.order_item_id).toBeNull();
      expect(
        host().querySelector('[data-testid="commission-adjustment-order-locked"]'),
      ).not.toBeNull();
    });

    it('re-enables the order link when the commission is cleared', () => {
      const controls = fixture.componentInstance.form.controls;
      fillValidForm();
      controls.order_item_commission_id.setValue(91);
      expect(controls.order_id.disabled).toBe(true);

      controls.order_item_commission_id.setValue(null);

      expect(controls.order_id.enabled).toBe(true);
      // The order item stays frozen: it still has no order to hang off.
      expect(controls.order_item_id.disabled).toBe(true);
    });

    it('omits the frozen order links from the payload', () => {
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      fillValidForm();
      fixture.componentInstance.form.controls.order_id.setValue(1201);
      fixture.componentInstance.form.controls.order_item_commission_id.setValue(91);

      fixture.componentInstance.submit();
      confirmResult.next(true);
      confirmResult.complete();
      fixture.detectChanges();

      const payload = api.createAdjustment.mock.calls[0]![0] as Record<string, unknown>;
      expect(payload['order_item_commission_id']).toBe(91);
      expect('order_id' in payload).toBe(false);
      expect('order_item_id' in payload).toBe(false);
    });
  });

  describe('the mandatory confirmation (Constraint 11)', () => {
    beforeEach(() => {
      fillValidForm();
      fixture.componentInstance.submit();
      fixture.detectChanges();
    });

    it('opens a destructive ConfirmDialog naming tenant, vendor, signed amount and type', () => {
      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(api.createAdjustment).not.toHaveBeenCalled();

      const [component, config] = dialog.open.mock.calls[0]!;
      expect(component).toBe(ConfirmDialogComponent);
      expect(config.data.title).toBe('commissions.adjustments.confirm.title');
      expect(config.data.body).toBe('commissions.adjustments.confirm.body');
      expect(config.data.destructive).toBe(true);
      expect(config.data.bodyParams.amount).toBe('-25.00');
      expect(config.data.bodyParams.type).toBe('commissions.adjustmentType.goodwill');
      expect(config.data.bodyParams.tenant).toBeTruthy();
      expect(config.data.bodyParams.vendor).toBeTruthy();
    });

    /** Two clicks must never become two ledger entries. */
    it('blocks a second submit while the dialog is open', () => {
      expect(fixture.componentInstance.confirming()).toBe(true);
      expect(fixture.componentInstance.submitDisabled()).toBe(true);
      expect(submitButton().disabled).toBe(true);

      fixture.componentInstance.submit();
      fixture.componentInstance.submit();

      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(api.createAdjustment).not.toHaveBeenCalled();
    });

    it('sends nothing when the operator cancels, and re-enables the button', () => {
      confirmResult.next(false);
      confirmResult.complete();
      fixture.detectChanges();

      expect(api.createAdjustment).not.toHaveBeenCalled();
      expect(fixture.componentInstance.confirming()).toBe(false);
      expect(submitButton().disabled).toBe(false);
    });

    it('sends exactly once when the operator confirms', () => {
      confirmResult.next(true);
      confirmResult.complete();
      fixture.detectChanges();

      expect(api.createAdjustment).toHaveBeenCalledTimes(1);
    });
  });

  describe('the in-flight request', () => {
    let pending: Subject<CommissionAdjustment | undefined>;

    beforeEach(() => {
      pending = new Subject<CommissionAdjustment | undefined>();
      api.createAdjustment.mockReturnValue(pending.asObservable());

      fillValidForm();
      fixture.componentInstance.submit();
      confirmResult.next(true);
      confirmResult.complete();
      fixture.detectChanges();
    });

    /** The button must stay disabled for the **whole** round trip. */
    it('keeps the submit button disabled until the response arrives', () => {
      expect(fixture.componentInstance.busy()).toBe(true);
      expect(submitButton().disabled).toBe(true);

      // A repeat click mid-flight must not reach the network a second time.
      fixture.componentInstance.submit();
      expect(api.createAdjustment).toHaveBeenCalledTimes(1);

      pending.next(createdRow());
      pending.complete();
      fixture.detectChanges();

      expect(fixture.componentInstance.busy()).toBe(false);
    });

    it('suppresses the unsaved-changes guard while submitting', () => {
      expect(fixture.componentInstance.form.dirty).toBe(true);
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    });
  });

  describe('on success', () => {
    beforeEach(() => {
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      fillValidForm();
      fixture.componentInstance.submit();
      confirmResult.next(true);
      confirmResult.complete();
      fixture.detectChanges();
    });

    /**
     * Constraint 14: `amount` goes out as the string the operator typed. The
     * server re-scales it with bcmath, so `"-25"` comes back as `"-25.00"`.
     */
    it('serialises amount as a string and omits the fields the server derives', () => {
      const payload = api.createAdjustment.mock.calls[0]![0] as Record<string, unknown>;
      expect(typeof payload['amount']).toBe('string');
      expect(payload['amount']).toBe('-25.00');
      expect(payload['tenant_id']).toBe(4);
      expect(payload['type']).toBe(CommissionAdjustmentType.GOODWILL);
      expect('refund_id' in payload).toBe(false);
      expect('actor_id' in payload).toBe(false);
      expect('actor_type' in payload).toBe(false);
      // Optional links are omitted rather than sent as an explicit null.
      expect('order_id' in payload).toBe(false);
    });

    /**
     * The success path navigates away so the form is never left resubmittable,
     * and it reads the 201 body rather than echoing the form (Constraint 13).
     */
    it('toasts, clears the dirty flag and navigates to the ledger with the created id', () => {
      expect(toast.success).toHaveBeenCalledWith('commissions.adjustments.form.created');
      expect(fixture.componentInstance.form.pristine).toBe(true);
      expect(router.navigate).toHaveBeenCalledWith(['/commission-adjustments'], {
        queryParams: { highlight: 33 },
      });
    });
  });

  describe('error handling', () => {
    beforeEach(() => {
      fillValidForm();
    });

    function submitAndFail(error: unknown): void {
      api.createAdjustment.mockReturnValue(throwError(() => error));
      fixture.componentInstance.submit();
      confirmResult.next(true);
      confirmResult.complete();
      fixture.detectChanges();
    }

    /**
     * `CommissionConfigurationException::render()` puts the domain message under
     * the literal key `commission`, which is **not** a form field. A naive
     * `setErrors` loop drops it; it must reach the form-level summary.
     */
    it('routes the domain 422 under errors.commission into the form-level summary', () => {
      submitAndFail({
        statusCode: 422,
        message: 'Vendor is not approved on this tenant.',
        errors: { commission: ['Vendor is not approved on this tenant.'] },
      });

      expect(fixture.componentInstance.formError()).toBe('Vendor is not approved on this tenant.');
      const summary = host().querySelector('[data-testid="commission-adjustment-form-error"]');
      expect(summary).not.toBeNull();
      expect(summary?.textContent).toContain('Vendor is not approved on this tenant.');
      // It must not have been silently attached to an unrelated control either.
      expect(fixture.componentInstance.form.controls.amount.getError('api')).toBeFalsy();
    });

    it('maps field 422s onto their controls', () => {
      submitAndFail({
        statusCode: 422,
        message: 'Validation Error',
        errors: {
          amount: ['The amount format is invalid.'],
          currency_id: ['The currency id must be at least 1.'],
        },
      });

      expect(fixture.componentInstance.form.controls.amount.getError('api')).toBe(
        'The amount format is invalid.',
      );
      expect(fixture.componentInstance.form.controls.currency_id.getError('api')).toBe(
        'The currency id must be at least 1.',
      );
      expect(fixture.componentInstance.controlError('amount')).toBe(
        'The amount format is invalid.',
      );
    });

    /**
     * Constraint 7: the after-validator attaches
     * `commission::app.adjustments.not-found` → "Commission adjustment not
     * found." to the `reason` key. That message is simply wrong and is replaced.
     */
    it('overrides the bogus server message on the reason field', () => {
      submitAndFail({
        statusCode: 422,
        message: 'Validation Error',
        errors: { reason: ['Commission adjustment not found.'] },
      });

      expect(fixture.componentInstance.controlError('reason')).toBe(
        'commissions.adjustments.form.validation.reasonRequired',
      );
      expect(host().textContent).not.toContain('Commission adjustment not found.');
    });

    /**
     * Constraint 11 — the write has no idempotency, so an *ambiguous* failure
     * must never leave the operator able to press submit again. A transport
     * failure (statusCode 0) and a gateway 502/503/504 may each have committed
     * before the reply was lost.
     */
    describe('ambiguous failure', () => {
      function unknownPanel(): HTMLElement | null {
        return host().querySelector('[data-testid="commission-adjustment-outcome-unknown"]');
      }

      for (const statusCode of [0, 502, 503, 504]) {
        it(`blocks resubmission and offers a lookup after a ${statusCode} response`, () => {
          submitAndFail({ statusCode, message: 'Connection lost' });

          expect(fixture.componentInstance.outcomeUnknown()).toBe(true);
          expect(unknownPanel()).not.toBeNull();
          // The critical assertion: submit is unusable, so a second money
          // movement cannot be triggered by a reflexive click.
          expect(submitButton().disabled).toBe(true);
          // ...and it is not dressed up as an ordinary error the operator would
          // read as "that failed, try again".
          expect(fixture.componentInstance.formError()).toBeNull();
        });
      }

      it('stamps every submission with an idempotency key in metadata', () => {
        fillValidForm();
        fixture.componentInstance.submit();
        confirmResult.next(true);
        confirmResult.complete();

        const payload = api.createAdjustment.mock.calls[0]![0] as {
          metadata?: Record<string, unknown>;
        };
        expect(typeof payload.metadata?.['idempotency_key']).toBe('string');
      });

      it('navigates to the row when the lookup proves the write landed', () => {
        const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
        api.findAdjustmentByIdempotencyKey.mockReturnValue(of(createdRow()));
        submitAndFail({ statusCode: 0, message: 'Connection lost' });

        fixture.componentInstance.checkOutcome();
        fixture.detectChanges();

        expect(navigate).toHaveBeenCalledWith(['/commission-adjustments'], {
          queryParams: { highlight: 33 },
        });
        // Resolved: no lingering block, and the form is pristine so the
        // unsaved-changes guard does not fire on the way out.
        expect(fixture.componentInstance.outcomeUnknown()).toBe(false);
        expect(fixture.componentInstance.form.dirty).toBe(false);
      });

      it('offers an explicit retry only once the lookup came back empty', () => {
        api.findAdjustmentByIdempotencyKey.mockReturnValue(of(undefined));
        submitAndFail({ statusCode: 0, message: 'Connection lost' });

        // Before the check there is no retry affordance at all.
        expect(host().querySelector('[data-testid="commission-adjustment-retry"]')).toBeNull();

        fixture.componentInstance.checkOutcome();
        fixture.detectChanges();

        expect(fixture.componentInstance.recoveredRow()).toBeNull();
        expect(host().querySelector('[data-testid="commission-adjustment-retry"]')).not.toBeNull();
      });

      it('keeps the outcome unknown when the lookup itself fails', () => {
        api.findAdjustmentByIdempotencyKey.mockReturnValue(
          throwError(() => ({ statusCode: 0, message: 'Connection lost' })),
        );
        submitAndFail({ statusCode: 0, message: 'Connection lost' });

        fixture.componentInstance.checkOutcome();
        fixture.detectChanges();

        expect(fixture.componentInstance.outcomeCheckFailed()).toBe(true);
        // Still unknown, so still no retry button and still no usable submit.
        expect(fixture.componentInstance.recoveredRow()).toBeUndefined();
        expect(host().querySelector('[data-testid="commission-adjustment-retry"]')).toBeNull();
        expect(submitButton().disabled).toBe(true);
      });

      it('reuses the same key across a retry of the same submission', () => {
        api.findAdjustmentByIdempotencyKey.mockReturnValue(of(undefined));
        submitAndFail({ statusCode: 0, message: 'Connection lost' });
        const firstKey = (
          api.createAdjustment.mock.calls[0]![0] as { metadata: Record<string, unknown> }
        ).metadata['idempotency_key'];

        fixture.componentInstance.checkOutcome();
        api.createAdjustment.mockReturnValue(of(createdRow()));
        // The retry opens a *second* confirm dialog, so it needs a live
        // subject — the first was completed by `submitAndFail`.
        confirmResult = new Subject<boolean | undefined>();
        fixture.componentInstance.retryAfterCheck();
        confirmResult.next(true);
        confirmResult.complete();

        const secondKey = (
          api.createAdjustment.mock.calls[1]![0] as { metadata: Record<string, unknown> }
        ).metadata['idempotency_key'];
        // Same logical write, same key — which is what lets the server-side
        // firstOrCreate in backend-patches/finance-write-safety.patch dedupe it.
        expect(secondKey).toBe(firstKey);
      });
    });

    /**
     * Constraint 12: a non-existent `currency_id` passes validation and every
     * domain check, then violates the FK at insert → an unmapped 500.
     *
     * Deliberately **not** treated as an ambiguous outcome: the FK violation
     * aborts the insert, so nothing was written and an ordinary retry is safe.
     */
    it('renders dedicated copy for the FK-violation 500', () => {
      submitAndFail({ statusCode: 500, message: 'Server Error' });

      expect(fixture.componentInstance.formError()).toBe(
        'commissions.adjustments.form.error.server',
      );
      expect(fixture.componentInstance.busy()).toBe(false);
      expect(submitButton().disabled).toBe(false);
    });

    /** A failed write leaves the form resubmittable — and still dirty. */
    it('re-enables the form after a failure so the operator can correct and retry', () => {
      submitAndFail({ statusCode: 422, message: 'Validation Error', errors: { amount: ['bad'] } });

      expect(fixture.componentInstance.submitDisabled()).toBe(false);
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    });
  });

  it('flags a metadata row with a value but no key', () => {
    fixture.componentInstance.addMetadataPair();
    fixture.componentInstance.metadataPairs.controls[0]!.patchValue({ key: '', value: 'x' });
    fixture.componentInstance.metadataPairs.markAsTouched();
    fixture.detectChanges();

    // The error lives on the FormArray, not the parent group.
    expect(fixture.componentInstance.metadataPairs.hasError('metadataKeyRequired')).toBe(true);
    expect(fixture.componentInstance.metadataError()).toBe(
      'commissions.adjustments.form.validation.metadataKeyRequired',
    );
  });

  it('flags duplicate metadata keys before submit', () => {
    fixture.componentInstance.addMetadataPair();
    fixture.componentInstance.addMetadataPair();
    fixture.componentInstance.metadataPairs.controls[0]!.patchValue({ key: 'ticket', value: 'A' });
    fixture.componentInstance.metadataPairs.controls[1]!.patchValue({ key: 'ticket', value: 'B' });
    fixture.componentInstance.metadataPairs.markAsTouched();
    fixture.detectChanges();

    expect(fixture.componentInstance.metadataPairs.hasError('metadataDuplicate')).toBe(true);
    expect(fixture.componentInstance.metadataError()).toBe(
      'commissions.adjustments.form.validation.metadataDuplicate',
    );
  });

  it('blocks submit while a metadata row has a value but no key', () => {
    fillValidForm();
    fixture.componentInstance.addMetadataPair();
    fixture.componentInstance.metadataPairs.controls[0]!.patchValue({ key: '', value: 'dropped' });
    fixture.detectChanges();

    fixture.componentInstance.submit();

    // Blocking is the safe design: silently dropping the row would lose the
    // operator's typed value without a trace.
    expect(api.createAdjustment).not.toHaveBeenCalled();
    expect(fixture.componentInstance.metadataError()).toBe(
      'commissions.adjustments.form.validation.metadataKeyRequired',
    );
  });

  it('serializes filled metadata pairs into the payload metadata object', () => {
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fillValidForm();
    fixture.componentInstance.addMetadataPair();
    fixture.componentInstance.metadataPairs.controls[0]!.patchValue({
      key: 'ticket',
      value: 'SUP-991',
    });
    fixture.detectChanges();

    // The write is gated behind the mandatory confirm dialog (Constraint 11).
    fixture.componentInstance.submit();
    confirmResult.next(true);
    confirmResult.complete();
    fixture.detectChanges();

    expect(api.createAdjustment).toHaveBeenCalledTimes(1);
    const payload = api.createAdjustment.mock.calls[0]![0] as {
      metadata: Record<string, unknown>;
    };
    expect(payload.metadata).toMatchObject({ ticket: 'SUP-991' });
  });

  it('leaves the form without confirming when cancel is pressed', () => {
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.componentInstance.cancel();

    expect(dialog.open).not.toHaveBeenCalled();
    expect(api.createAdjustment).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/commission-adjustments']);
  });
});

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

/**
 * The 201 body. Constraint 13: because `order_item_commission_id` was supplied,
 * the action overwrote `order_id`/`order_item_id` with the commission's own —
 * which is why the created row is read rather than the form echoed.
 */
function createdRow(): CommissionAdjustment {
  return {
    id: 33,
    tenant_id: 4,
    vendor_id: 42,
    order_id: 1201,
    order_item_id: 5570,
    refund_id: null,
    order_item_commission_id: 91,
    currency_id: 1,
    amount: '-25.00',
    type: CommissionAdjustmentType.GOODWILL,
    type_label: 'Goodwill',
    reason: 'Goodwill credit for late delivery',
    actor_id: 3,
    actor_type: 'Modules\\Admin\\App\\Models\\Admin',
    metadata: null,
    created_at: '2026-08-02T09:12:00.000000Z',
  };
}
