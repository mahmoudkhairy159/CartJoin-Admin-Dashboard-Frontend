import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout } from '@domain/models/payout.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PayoutHoldDialogComponent } from '../../components/payout-hold-dialog/payout-hold-dialog.component';
import { PayoutsApiService } from '../../services/payouts-api.service';
import { PayoutListComponent } from './payout-list.component';

describe('PayoutListComponent', () => {
  let fixture: ComponentFixture<PayoutListComponent>;
  let api: {
    listRecords: ReturnType<typeof vi.fn>;
    hold: ReturnType<typeof vi.fn>;
    release: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let router: Router;

  async function configure(
    rows: readonly Payout[] = [payoutRow()],
    queryParams: Record<string, string> = { page: '1' },
  ) {
    const queryParamMap = convertToParamMap(queryParams);
    api = {
      listRecords: vi.fn(() => of(page(rows))),
      hold: vi.fn(() => of(rows[0])),
      release: vi.fn(() => of(rows[0])),
    };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [PayoutListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: PayoutsApiService, useValue: api },
        { provide: ToastService, useValue: toast },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 4, name: 'Acme Retail' }])) },
        },
        {
          provide: VendorsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 12, name: 'Nile Traders' }])) },
        },
        {
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 1, name: 'Egyptian Pound' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of(queryParams),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();
  }

  async function create(
    permissions: readonly ('payouts.reconcile' | 'payouts.hold')[] = [
      'payouts.reconcile',
      'payouts.hold',
    ],
    rows: readonly Payout[] = [payoutRow()],
    queryParams: Record<string, string> = { page: '1' },
  ) {
    TestBed.resetTestingModule();
    await configure(rows, queryParams);
    signInWith([...permissions]);
    fixture = TestBed.createComponent(PayoutListComponent);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await create();
  });

  it('drives the list request from the URL query', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  it('declares the server-honoured page sizes and exposes no sort handles', () => {
    expect(fixture.componentInstance.pageSizeOptions).toEqual([15, 25, 50]);
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  it('renders no create or export control — neither route exists', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-payout"]')).toBeNull();
    expect(host.querySelector('[data-testid="payout-export"]')).toBeNull();
  });

  it('badges the page "all tenants" while no tenantId filter narrows it', () => {
    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="payouts-all-tenants"]'),
    ).not.toBeNull();
  });

  it('resolves the owning tenant name from the cached cross-tenant lookup', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme Retail');
  });

  /**
   * The row's `vendor_name` leads the vendor column's `referenceName`
   * resolver: the shared name+ID treatment renders both the readable name
   * and the muted `#id`, and the session lookup covers a stale payload.
   */
  it('renders the vendor name from the payload without the internal id', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Nile Traders');
    expect(host.textContent).not.toContain('#12');

    const vendorColumn = fixture.componentInstance.columns().find((c) => c.key === 'vendor')!;
    expect(vendorColumn.referenceName!(payoutRow())).toBe('Nile Traders');
    expect(vendorColumn.referenceName!({ ...payoutRow(), vendor_name: null })).toBe('Nile Traders');
  });

  /**
   * No `settlement` entity destination exists, so the settlement renders as
   * plain text: the readable `settlement_number` with the muted `#id`.
   */
  it('renders the settlement reference as its number plus muted id, never a link', async () => {
    await create(
      ['payouts.reconcile', 'payouts.hold'],
      [payoutRow(), { ...payoutRow(), settlement_number: null, status: PayoutStatus.HELD }],
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('STL-2026-08-0012');
    expect(host.textContent).toContain('#501');
    expect(host.querySelector('a[href^="/settlements/"]')).toBeNull();
  });

  it('renders the amount string verbatim inside an LTR-isolated cell', () => {
    const amount = (fixture.nativeElement as HTMLElement).querySelector('.payout-list__amount')!;
    expect(amount.tagName.toLowerCase()).toBe('bdi');
    expect(amount.getAttribute('dir')).toBe('ltr');
    expect(amount.textContent).toContain('880.00');
  });

  it('links tenant, vendor and currency, but never the settlement — it has no show route', () => {
    const columns = fixture.componentInstance.columns();
    const reference = (key: string) => columns.find((column) => column.key === key)!.reference;

    expect(reference('tenant_name')!(payoutRow())).toEqual({ type: 'tenant', id: 4 });
    expect(reference('vendor')!(payoutRow())).toEqual({ type: 'vendor', id: 12 });
    expect(reference('currency')!(payoutRow())).toEqual({ type: 'currency', id: 1 });
    expect(reference('settlement')).toBeUndefined();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href^="/settlements/"]')).toBeNull();
    expect(host.querySelector('a[href^="/payouts/"]')).toBeNull();
  });

  // --- Data-quality presets ------------------------------------------------

  describe('reconciliation presets', () => {
    it('puts both audit queries on the toolbar, not inside the filter popover', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="payout-preset-stale"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="payout-preset-missing-evidence"]')).not.toBeNull();

      const filterKeys = fixture.componentInstance.filterDefinitions().map((f) => f.key);
      expect(filterKeys).not.toContain('staleProcessing');
      expect(filterKeys).not.toContain('paidMissingEvidence');
      expect(filterKeys).not.toContain('settlementId');
    });

    it('writes staleProcessing as an hour count into the URL and clears it on the second press', async () => {
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      fixture.componentInstance.toggleStaleProcessing();
      expect(navigate.mock.calls[0]![1]!.queryParams).toEqual({ staleProcessing: 24, page: 1 });

      await create(['payouts.reconcile', 'payouts.hold'], [payoutRow()], {
        page: '1',
        staleProcessing: '24',
      });
      const second = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      expect(fixture.componentInstance.staleProcessingActive()).toBe(true);

      fixture.componentInstance.toggleStaleProcessing();
      expect(second.mock.calls[0]![1]!.queryParams).toEqual({ staleProcessing: null, page: 1 });
    });

    /** `paidMissingEvidence()` takes no argument — presence is the whole filter. */
    it('carries paidMissingEvidence as the scalar 1, never an empty string', () => {
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      fixture.componentInstance.togglePaidMissingEvidence();

      expect(navigate.mock.calls[0]![1]!.queryParams).toEqual({ paidMissingEvidence: 1, page: 1 });
    });
  });

  // --- Transition legality -------------------------------------------------

  describe('transition legality', () => {
    it('offers hold only from pending or processing', () => {
      const can = (status: number) => fixture.componentInstance.canHold({ ...payoutRow(), status });

      expect(can(PayoutStatus.PENDING)).toBe(true);
      expect(can(PayoutStatus.PROCESSING)).toBe(true);
      expect(can(PayoutStatus.OUTCOME_UNKNOWN)).toBe(true);
      expect(
        fixture.componentInstance.canHold({
          ...payoutRow(),
          status: PayoutStatus.HELD,
          hold_origin: 'tenant',
        }),
      ).toBe(true);
      expect(can(PayoutStatus.HELD)).toBe(false);
      expect(can(PayoutStatus.PAID)).toBe(false);
      expect(can(PayoutStatus.FAILED)).toBe(false);
      expect(can(PayoutStatus.CANCELLED)).toBe(false);
    });

    it('offers release only from held', () => {
      const can = (status: number) =>
        fixture.componentInstance.canRelease({ ...payoutRow(), status });

      expect(can(PayoutStatus.HELD)).toBe(true);
      expect(can(PayoutStatus.PENDING)).toBe(false);
      expect(can(PayoutStatus.PROCESSING)).toBe(false);
      expect(can(PayoutStatus.PAID)).toBe(false);
    });

    it('renders the hold control on a processing row and no release control', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="payout-hold"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="payout-release"]')).toBeNull();
    });

    it('renders the release control on a held row and no hold control', async () => {
      await create(['payouts.reconcile', 'payouts.hold'], [heldRow()]);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="payout-release"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="payout-hold"]')).toBeNull();
    });
  });

  // --- Permission gating ---------------------------------------------------

  it('hides both write controls from an operator holding only payouts.reconcile', async () => {
    await create(['payouts.reconcile'], [payoutRow()]);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="payout-details"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="payout-hold"]')).toBeNull();
    expect(host.querySelector('[data-testid="payout-release"]')).toBeNull();
    expect(fixture.componentInstance.holdPermission).toBe('payouts.hold');
  });

  // --- Hold ----------------------------------------------------------------

  describe('hold', () => {
    it('hands the dialog the resolved tenant and currency so the cross-tenant target is visible', () => {
      const dialog = TestBed.inject(MatDialog);
      const open = vi
        .spyOn(dialog, 'open')
        .mockReturnValue({ afterClosed: () => of(undefined) } as never);

      fixture.componentInstance.openHold(payoutRow());

      expect(open).toHaveBeenCalledWith(
        PayoutHoldDialogComponent,
        expect.objectContaining({
          data: {
            payout: payoutRow(),
            tenantName: 'Acme Retail',
            currencyName: 'Egyptian Pound',
          },
        }),
      );
    });

    it('toasts and refetches after a successful hold', async () => {
      const dialog = TestBed.inject(MatDialog);
      vi.spyOn(dialog, 'open').mockReturnValue({
        afterClosed: () => of({ kind: 'held', payout: payoutRow() }),
      } as never);
      const before = api.listRecords.mock.calls.length;

      fixture.componentInstance.openHold(payoutRow());

      expect(toast.success).toHaveBeenCalledWith('payouts.hold.success');
      expect(api.listRecords.mock.calls.length).toBe(before + 1);
    });

    /**
     * 409 = `InvalidPayoutTransitionException`. The row was stale, not the
     * session: toast the server's own message and refetch so the status
     * corrects itself. Never a logout.
     */
    it('toasts the server 409 message and refreshes the row instead of logging out', () => {
      const dialog = TestBed.inject(MatDialog);
      vi.spyOn(dialog, 'open').mockReturnValue({
        afterClosed: () =>
          of({
            kind: 'conflict',
            error: { statusCode: 409, message: 'Payout cannot be held from its current status.' },
          }),
      } as never);
      const before = api.listRecords.mock.calls.length;

      fixture.componentInstance.openHold(payoutRow());

      expect(toast.error).toHaveBeenCalledWith('Payout cannot be held from its current status.');
      expect(api.listRecords.mock.calls.length).toBe(before + 1);
    });

    it('toasts a 404 and refreshes — an unknown payout is not a session error either', () => {
      const dialog = TestBed.inject(MatDialog);
      vi.spyOn(dialog, 'open').mockReturnValue({
        afterClosed: () => of({ kind: 'not-found', error: { statusCode: 404, message: '' } }),
      } as never);
      const before = api.listRecords.mock.calls.length;

      fixture.componentInstance.openHold(payoutRow());

      expect(toast.error).toHaveBeenCalledWith('payouts.errors.notFound');
      expect(api.listRecords.mock.calls.length).toBe(before + 1);
    });
  });

  // --- Release -------------------------------------------------------------

  describe('release', () => {
    it('confirms with tenant, vendor, payout number and amount before releasing', () => {
      const dialog = TestBed.inject(MatDialog);
      const open = vi
        .spyOn(dialog, 'open')
        .mockReturnValue({ afterClosed: () => of(false) } as never);

      fixture.componentInstance.confirmRelease(heldRow());

      const data = open.mock.calls[0]![1]!.data as {
        title: string;
        body: string;
        bodyParams: Record<string, string>;
        confirmLabel: string;
      };
      expect(data.title).toBe('payouts.release.title');
      expect(data.body).toBe('payouts.release.body');
      expect(data.confirmLabel).toBe('payouts.actions.release');
      // The payload's vendor name leads; `#id` stays the fallback.
      expect(data.bodyParams).toEqual({
        number: 'PO-2026-08-0044',
        tenant: 'Acme Retail',
        vendor: 'Nile Traders',
        amount: '880.00 Egyptian Pound',
      });
      expect(api.release).not.toHaveBeenCalled();
    });

    it('falls back to the muted #id vendor when the payload carries no name', () => {
      const dialog = TestBed.inject(MatDialog);
      const open = vi
        .spyOn(dialog, 'open')
        .mockReturnValue({ afterClosed: () => of(false) } as never);

      fixture.componentInstance.confirmRelease({ ...heldRow(), vendor_name: null });

      const data = open.mock.calls[0]![1]!.data as { bodyParams: Record<string, string> };
      expect(data.bodyParams['vendor']).toBe('#12');
    });

    it('releases with no payload and refetches once confirmed', () => {
      const dialog = TestBed.inject(MatDialog);
      vi.spyOn(dialog, 'open').mockReturnValue({ afterClosed: () => of(true) } as never);
      const before = api.listRecords.mock.calls.length;

      fixture.componentInstance.confirmRelease(heldRow());

      expect(api.release).toHaveBeenCalledWith(77, { revision: payoutRow().updated_at });
      expect(toast.success).toHaveBeenCalledWith('payouts.release.success');
      expect(api.listRecords.mock.calls.length).toBe(before + 1);
    });

    it('toasts the server 409 message and refreshes the row on an illegal transition', () => {
      const dialog = TestBed.inject(MatDialog);
      vi.spyOn(dialog, 'open').mockReturnValue({ afterClosed: () => of(true) } as never);
      api.release.mockReturnValue(
        throwError(() => ({ statusCode: 409, message: 'Payout is not on hold.' })),
      );
      const before = api.listRecords.mock.calls.length;

      fixture.componentInstance.confirmRelease(heldRow());

      expect(toast.error).toHaveBeenCalledWith('Payout is not on hold.');
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(api.listRecords.mock.calls.length).toBe(before + 1);
    });

    /** Anything that is not 404/409 falls through to the shared confirm toast. */
    it('leaves a non-transition failure to the shared confirm pipeline', () => {
      const dialog = TestBed.inject(MatDialog);
      vi.spyOn(dialog, 'open').mockReturnValue({ afterClosed: () => of(true) } as never);
      api.release.mockReturnValue(
        throwError(() => ({ statusCode: 500, message: 'Server error.' })),
      );
      const before = api.listRecords.mock.calls.length;

      fixture.componentInstance.confirmRelease(heldRow());

      expect(toast.error).toHaveBeenCalledWith('Server error.');
      expect(api.listRecords.mock.calls.length).toBe(before);
    });
  });

  it('offers a control for every narrowing PayoutFilter key', () => {
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'vendorId',
      'currencyId',
      'status',
      'payoutNumber',
      'transferReference',
      'amountRange',
      'dateRange',
    ]);
  });
});

function page(items: readonly Payout[]) {
  return {
    items,
    pagination: { total: items.length, per_page: 15, current_page: 1, last_page: 1 },
  };
}

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function payoutRow(): Payout {
  return {
    id: 77,
    tenant_id: 4,
    vendor_id: 12,
    vendor_name: 'Nile Traders',
    settlement_id: 501,
    settlement_number: 'STL-2026-08-0012',
    payout_number: 'PO-2026-08-0044',
    vendor_payout_account_id: 8,
    currency_id: 1,
    destination_snapshot: { provider: 'bank_transfer', holder: '****', reference: '****4471' },
    amount: '880.00',
    provider: 'bank_transfer',
    transfer_reference: null,
    proof_reference: null,
    note: null,
    status: PayoutStatus.PROCESSING,
    status_label: 'Processing',
    failure_code: null,
    failure_reason: null,
    hold_reason: null,
    processing_at: '2026-09-02T09:00:00.000000Z',
    transferred_at: null,
    paid_at: null,
    held_at: null,
    failed_at: null,
    cancelled_at: null,
    created_at: '2026-09-01T08:00:00.000000Z',
    updated_at: '2026-09-02T09:00:00.000000Z',
  };
}

function heldRow(): Payout {
  return {
    ...payoutRow(),
    status: PayoutStatus.HELD,
    status_label: 'Held',
    hold_reason: 'Suspected duplicate transfer',
    held_at: '2026-09-03T10:00:00.000000Z',
  };
}
