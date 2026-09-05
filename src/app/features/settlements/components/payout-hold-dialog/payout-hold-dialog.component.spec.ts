import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NEVER, of, throwError } from 'rxjs';

import { PayoutStatus } from '@domain/enums/payout-status';
import {
  PAYOUT_HOLD_REASON_MAX_LENGTH,
  PAYOUT_HOLD_REASON_MIN_LENGTH,
  Payout,
} from '@domain/models/payout.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PayoutsApiService } from '../../services/payouts-api.service';
import { PayoutHoldDialogComponent } from './payout-hold-dialog.component';

describe('PayoutHoldDialogComponent', () => {
  let fixture: ComponentFixture<PayoutHoldDialogComponent>;
  const close = vi.fn();
  const hold = vi.fn();

  async function create(
    data: {
      payout?: Payout;
      tenantName?: string | null;
      currencyName?: string | null;
    } = {},
  ) {
    TestBed.resetTestingModule();
    close.mockReset();
    hold.mockReset().mockReturnValue(of(payoutRow()));

    await TestBed.configureTestingModule({
      imports: [PayoutHoldDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            payout: data.payout ?? payoutRow(),
            tenantName: data.tenantName === undefined ? 'Acme Retail' : data.tenantName,
            currencyName: data.currencyName === undefined ? 'Egyptian Pound' : data.currencyName,
          },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: PayoutsApiService, useValue: { hold } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PayoutHoldDialogComponent);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await create();
  });

  // --- The cross-tenant safety block ---------------------------------------

  /**
   * `holdForAdmin()` resolves the payout with `findAny()` — unscoped across
   * every tenant. Identity is the only guard against pausing the wrong
   * tenant's money, so this block is a requirement, not decoration.
   */
  it('names the tenant, vendor, payout number and amount of the target', () => {
    const target = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="payout-hold-target"]',
    )!;

    expect(target).not.toBeNull();
    expect(target.textContent).toContain('Acme Retail');
    expect(target.textContent).toContain('#12');
    expect(target.textContent).toContain('PO-2026-08-0044');
    // DECIMAL string plus the currency name — concatenated, never arithmetic.
    expect(target.textContent).toContain('880.00');
    expect(target.textContent).toContain('Egyptian Pound');
  });

  it('falls back to #tenant_id when the lookup could not resolve a name', async () => {
    await create({ tenantName: null });
    expect(fixture.componentInstance.tenantLabel()).toBe('#4');
  });

  it('shows the bare amount when the currency is unknown, never a fabricated symbol', async () => {
    await create({ currencyName: null });
    expect(fixture.componentInstance.amountLabel()).toBe('880.00');
  });

  it('falls back to #id when the payout has no number', async () => {
    await create({ payout: { ...payoutRow(), payout_number: null } });
    expect(fixture.componentInstance.payoutNumber()).toBe('#77');
  });

  // --- Reason validation (HoldPayoutRequest: required, 3–2000) -------------

  it('mirrors the backend bounds exactly', () => {
    expect(fixture.componentInstance.minLength).toBe(PAYOUT_HOLD_REASON_MIN_LENGTH);
    expect(fixture.componentInstance.maxLength).toBe(PAYOUT_HOLD_REASON_MAX_LENGTH);
    expect(PAYOUT_HOLD_REASON_MIN_LENGTH).toBe(3);
    expect(PAYOUT_HOLD_REASON_MAX_LENGTH).toBe(2000);
  });

  it('refuses to submit an empty reason and surfaces the required error', () => {
    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(hold).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(fixture.componentInstance.reasonError()).toBe('validation.required');
  });

  it('refuses a reason shorter than 3 characters', () => {
    fixture.componentInstance.form.controls.reason.setValue('ab');
    fixture.componentInstance.submit();

    expect(hold).not.toHaveBeenCalled();
    expect(fixture.componentInstance.reasonError()).toBe(
      'payouts.hold.validation.reasonTooShort',
    );
  });

  it('refuses a reason longer than 2000 characters', () => {
    fixture.componentInstance.form.controls.reason.setValue('x'.repeat(2001));
    fixture.componentInstance.submit();

    expect(hold).not.toHaveBeenCalled();
    expect(fixture.componentInstance.reasonError()).toBe('payouts.hold.validation.reasonTooLong');
  });

  it('accepts the boundary lengths the backend accepts', () => {
    const control = fixture.componentInstance.form.controls.reason;

    control.setValue('abc');
    expect(control.valid).toBe(true);

    control.setValue('x'.repeat(2000));
    expect(control.valid).toBe(true);
  });

  // --- Submission ----------------------------------------------------------

  it('sends only a trimmed {reason} and closes with the held result', () => {
    fixture.componentInstance.form.controls.reason.setValue('  Suspected duplicate transfer  ');
    fixture.componentInstance.submit();

    expect(hold).toHaveBeenCalledTimes(1);
    expect(hold.mock.calls[0]![0]).toBe(77);
    expect(hold.mock.calls[0]![1]).toEqual({ reason: 'Suspected duplicate transfer' });
    expect(close).toHaveBeenCalledWith({ kind: 'held', payout: payoutRow() });
  });

  it('suppresses the interceptor forbidden toast so a 403 renders inline once', () => {
    fixture.componentInstance.form.controls.reason.setValue('Fraud review');
    fixture.componentInstance.submit();

    expect(hold.mock.calls[0]![2]).toEqual(expect.objectContaining({ context: expect.anything() }));
  });

  /**
   * 409 = `InvalidPayoutTransitionException` — the payout left
   * `pending`/`processing` since the list was fetched. The dialog hands it
   * back so the caller can toast the server message and refresh the row.
   */
  it('closes with a conflict result on 409 rather than blaming the field', () => {
    const error = { statusCode: 409, message: 'Payout cannot be held from its current status.' };
    hold.mockReturnValue(throwError(() => error));

    fixture.componentInstance.form.controls.reason.setValue('Fraud review');
    fixture.componentInstance.submit();

    expect(close).toHaveBeenCalledWith({ kind: 'conflict', error });
    expect(fixture.componentInstance.busy()).toBe(false);
  });

  it('closes with a not-found result on 404 — an unknown payout is never a session error', () => {
    const error = { statusCode: 404, message: 'Not found.' };
    hold.mockReturnValue(throwError(() => error));

    fixture.componentInstance.form.controls.reason.setValue('Fraud review');
    fixture.componentInstance.submit();

    expect(close).toHaveBeenCalledWith({ kind: 'not-found', error });
  });

  it('keeps the dialog open on a 422 and maps the message onto the reason field', () => {
    hold.mockReturnValue(
      throwError(() => ({
        statusCode: 422,
        message: 'invalid',
        errors: { reason: ['The reason must be at least 3 characters.'] },
      })),
    );

    fixture.componentInstance.form.controls.reason.setValue('Fraud review');
    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(close).not.toHaveBeenCalled();
    expect(fixture.componentInstance.form.controls.reason.getError('api')).toBe(
      'The reason must be at least 3 characters.',
    );
    // The typed text survives so the operator can correct it in place.
    expect(fixture.componentInstance.form.controls.reason.value).toBe('Fraud review');
  });

  it('renders a form-level summary for an unmapped failure and stays open', () => {
    hold.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'Server error.' })));

    fixture.componentInstance.form.controls.reason.setValue('Fraud review');
    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(close).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="payout-hold-error"]'),
    ).not.toBeNull();
    expect(fixture.componentInstance.formError()).toBe('errors.server');
  });

  it('will not double-submit or close while a hold request is in flight', () => {
    hold.mockReturnValue(NEVER);
    fixture.componentInstance.form.controls.reason.setValue('Fraud review');

    fixture.componentInstance.submit();
    expect(fixture.componentInstance.busy()).toBe(true);

    fixture.componentInstance.submit();
    fixture.componentInstance.close();

    expect(hold).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });
});

function payoutRow(): Payout {
  return {
    id: 77,
    tenant_id: 4,
    vendor_id: 12,
    settlement_id: 501,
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
