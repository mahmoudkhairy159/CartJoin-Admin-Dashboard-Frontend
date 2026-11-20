import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { PayoutsApiService } from '../../services/payouts-api.service';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout } from '@domain/models/payout.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import {
  PayoutDetailsDialogComponent,
  PayoutDetailsDialogResult,
} from './payout-details-dialog.component';

/**
 * The payout "detail" panel — rendered from the loaded list row (no show
 * route), now composed from the shared info-card skeleton. The dialog
 * contract (MAT_DIALOG_DATA + the `filter-settlement` close result) is what
 * the list depends on; the markup assertions pin the readability behaviour.
 */
describe('PayoutDetailsDialogComponent', () => {
  let fixture: ComponentFixture<PayoutDetailsDialogComponent>;
  const close = vi.fn();
  let currentRow: Payout;

  async function create(payout: Payout = payoutRow(), permissions: readonly PermissionKey[] = []) {
    currentRow = payout;
    TestBed.resetTestingModule();
    close.mockReset();

    await TestBed.configureTestingModule({
      imports: [PayoutDetailsDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        provideRouter([]),
        { provide: MAT_DIALOG_DATA, useValue: { payout } },
        { provide: PayoutsApiService, useValue: { history: () => of(undefined) } },
        { provide: MatDialogRef, useValue: { close } },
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
      ],
    }).compileComponents();

    signInWith(permissions);
    fixture = TestBed.createComponent(PayoutDetailsDialogComponent);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await create();
  });

  it('links the settlement reference to its existing filtered list with permission', async () => {
    await create(payoutRow(), [SETTLEMENT_PERMISSIONS.showAll]);
    const anchor = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      '.payout-details__settlement',
    );
    expect(anchor?.getAttribute('href')).toBe('/settlements?settlementNumber=STL-2026-08-0012');
    expect(anchor?.textContent).not.toContain('#501');
    expect(anchor?.title).toBe('STL-2026-08-0012');
    await create(payoutRow(), []);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.payout-details__settlement'),
    ).toBeNull();
  });

  it('renders from the loaded row without any request surface', () => {
    // The very row object handed to the dialog is what renders — the panel
    // performs no request (there is no show route to refetch from).
    expect(fixture.componentInstance.payout).toBe(currentRow);
  });

  it('renders the shared readable name treatment for tenant and vendor', async () => {
    await create(payoutRow(), [
      'payouts.reconcile',
      'tenants.show',
      'vendors.show',
      'currencies.show',
    ]);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Acme Retail');
    expect(host.textContent).not.toContain('#4');
    // Payload `vendor_name` leads — a bare `#id` vendor is gone.
    expect(host.textContent).toContain('Nile Traders');
    expect(host.textContent).not.toContain('#12');
    expect(host.textContent).toContain('Egyptian Pound');
  });

  it('uses the cached vendor name when the payload carries no name', async () => {
    await create({ ...payoutRow(), vendor_name: null }, []);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('#12');
  });

  /** No `settlement` destination exists — number + muted id, never a link. */
  it('renders the settlement reference as its number without internal id metadata, never a link', async () => {
    await create(payoutRow(), ['payouts.reconcile']);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('STL-2026-08-0012');
    expect(host.textContent).not.toContain('#501');
    expect(host.querySelector('a[href^="/settlements/"]')).toBeNull();
  });

  it('renders the dash for a payout with no settlement', async () => {
    await create({ ...payoutRow(), settlement_id: null, settlement_number: null }, []);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('payouts.emptyValue');
  });

  /**
   * A payout account has no name anywhere on this surface — the muted `#id`
   * is the documented fallback, rendered through the shared label treatment.
   */
  it('renders the payout account as the muted #id and the dash when absent', async () => {
    await create(payoutRow(), []);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('#8');

    await create({ ...payoutRow(), vendor_payout_account_id: null }, []);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('payouts.emptyValue');
  });

  it('prints the amount string verbatim inside an LTR-isolated figure', () => {
    const figure = (fixture.nativeElement as HTMLElement).querySelector('.app-money')!;
    expect(figure.tagName.toLowerCase()).toBe('bdi');
    expect(figure.getAttribute('dir')).toBe('ltr');
    expect(figure.textContent).toContain('880.00');
  });

  it('renders known destination fields openly and preserves server-masked values', () => {
    const host = fixture.nativeElement as HTMLElement;
    const destination = host.querySelector('[data-testid="payout-destination"]')!;
    expect(destination.querySelector('dl')).not.toBeNull();
    expect(destination.querySelector('[data-destination-field="provider"]')?.textContent).toContain(
      'Bank transfer',
    );
    expect(destination.querySelector('[data-destination-field="holder"]')?.textContent).toContain(
      '****',
    );
    expect(destination.textContent).toContain('payouts.destination.provider');
    expect(destination.textContent).toContain('payouts.destination.holder');
    expect(destination.textContent).toContain('payouts.destination.reference');
    const reference = destination.querySelector('[data-destination-field="reference"] bdi')!;
    expect(reference.textContent).toBe('****4471');
    expect(reference.getAttribute('dir')).toBe('ltr');
    expect(reference.classList.contains('payout-details__reference')).toBe(true);
    expect(destination.querySelector('[data-destination-field="is_verified"]')).toBeNull();
    expect(destination.querySelector('.ri-lock-line')).not.toBeNull();
    expect(destination.textContent).toContain('payouts.details.destinationMasked');
    expect(host.querySelector('app-json-viewer')).toBeNull();
    expect(destination.querySelector('details')).toBeNull();
  });

  it('renders unexpected keys and compact JSON values without hiding data', async () => {
    await create({
      ...payoutRow(),
      destination_snapshot: {
        provider: 'bank_transfer',
        bank_name: 'Example Bank',
        routingMeta: { region: 'EG', code: 0 },
        supported_modes: ['bank', 'wallet'],
        attempts: 0,
        inactive: false,
        extra_note: null,
      },
    });
    const destination = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="payout-destination"]',
    )!;
    expect(destination.textContent).toContain('Bank name');
    expect(destination.textContent).toContain('Example Bank');
    expect(destination.textContent).toContain('Routing meta');
    expect(destination.textContent).toContain('{"region":"EG","code":0}');
    expect(destination.textContent).toContain('["bank","wallet"]');
    expect(
      destination.querySelector('[data-destination-field="attempts"] dd')?.textContent?.trim(),
    ).toBe('0');
    expect(
      destination.querySelector('[data-destination-field="inactive"] dd')?.textContent?.trim(),
    ).toBe('false');
    expect(
      destination.querySelector('[data-destination-field="extra_note"] dd')?.textContent?.trim(),
    ).toBe('null');
  });

  it.each([null, {}])('shows a short empty message for snapshot %j', async (snapshot) => {
    await create({ ...payoutRow(), destination_snapshot: snapshot });
    const destination = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="payout-destination"]',
    )!;
    expect(destination.textContent).toContain('payouts.destination.empty');
    expect(destination.querySelectorAll('[data-destination-field]')).toHaveLength(0);
    expect(destination.querySelector('app-json-viewer')).toBeNull();
  });

  it.each([
    [true, 'yes', 'success'],
    [false, 'no', 'muted'],
  ] as const)(
    'renders the seeded verification value %s as a chip',
    async (verified, label, variant) => {
      await create({
        ...payoutRow(),
        destination_snapshot: { provider: 'bank_transfer', is_verified: verified },
      });
      const destination = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="payout-destination"]',
      )!;
      const row = destination.querySelector('[data-destination-field="is_verified"]')!;
      expect(row.textContent).toContain('payouts.destination.verified');
      const chip = row.querySelector('app-status-chip')!;
      expect(chip.textContent).toContain('payouts.destination.' + label);
      expect(chip.classList.contains('app-status-chip--' + variant)).toBe(true);
      expect(destination.querySelectorAll('[data-destination-field]')).toHaveLength(2);
      expect(destination.textContent).not.toContain('payouts.destination.empty');
    },
  );

  it('renders only dated timeline events in chronological order', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('payouts.details.timeline');
    expect(host.textContent).toContain('payouts.fields.processingAt');
    expect(host.textContent).not.toContain('payouts.fields.heldAt');
    expect(fixture.componentInstance.timelineRows().map((row) => row.key)).toEqual([
      'payouts.fields.createdAt',
      'payouts.fields.processingAt',
    ]);
    expect(host.textContent).toContain('payouts.fields.createdAt');
  });

  it('renders the notes card only when the backend actually set one', async () => {
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'payouts.fields.holdReason',
    );

    await create({ ...payoutRow(), hold_reason: 'Suspected duplicate transfer' });
    const host = (fixture.nativeElement as HTMLElement).textContent!;
    expect(host).toContain('payouts.fields.holdReason');
    expect(host).toContain('Suspected duplicate transfer');
  });

  it('offers the settlement filter action only when a settlement is set', async () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="payout-filter-settlement"]',
      ),
    ).not.toBeNull();

    await create({ ...payoutRow(), settlement_id: null, settlement_number: null });
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="payout-filter-settlement"]',
      ),
    ).toBeNull();
  });

  it('closes with the filter-settlement result and keeps the contract intact', () => {
    fixture.componentInstance.filterBySettlement();
    expect(close).toHaveBeenCalledWith({
      kind: 'filter-settlement',
      settlementId: 501,
    } satisfies PayoutDetailsDialogResult);

    fixture.componentInstance.close();
    expect(close).toHaveBeenCalledWith();
  });
});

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
