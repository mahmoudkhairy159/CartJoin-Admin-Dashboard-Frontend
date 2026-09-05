import { HttpContext } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { ToastService } from '@core/notifications/toast.service';
import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Paginated } from '@core/models/paginated.model';
import { WalletAccountLifecycleResult } from '@domain/models/wallet.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WalletApiService } from '../../services/wallet-api.service';
import {
  AccountFreezeDialogComponent,
  AccountFreezeDialogData,
} from './account-freeze-dialog.component';

const ACCOUNT_UUID = 'c1f4a2b3-8d55-4e77-b0a1-6f3c9d2e5a10';

describe('AccountFreezeDialogComponent', () => {
  let fixture: ComponentFixture<AccountFreezeDialogComponent>;
  let api: { freeze: ReturnType<typeof vi.fn>; unfreeze: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function configure(
    data: AccountFreezeDialogData = { action: 'freeze', tenantId: 4 },
    response: Observable<WalletAccountLifecycleResult | undefined | never> = of(
      lifecycleAccount(),
    ),
  ) {
    TestBed.resetTestingModule();

    api = { freeze: vi.fn(() => response), unfreeze: vi.fn(() => response) };
    dialogRef = { close: vi.fn() };
    toast = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [AccountFreezeDialogComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WalletApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdown()) } },
        { provide: ToastService, useValue: toast },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountFreezeDialogComponent);
    fixture.detectChanges();
  }

  function fill(overrides: Partial<Record<string, unknown>> = {}) {
    fixture.componentInstance.form.patchValue({
      accountPublicId: ACCOUNT_UUID,
      tenantId: 4,
      reasonCode: 'AML_REVIEW',
      note: '',
      ...overrides,
    });
  }

  it('prefills the tenant from the case row it was opened from', () => {
    configure({ action: 'freeze', tenantId: 7 });
    expect(fixture.componentInstance.form.controls.tenantId.value).toBe(7);
  });

  /**
   * `WalletAccountStatusRequest` validates `tenant_id` and `reason_code` as
   * required. Both are mirrored client-side so a missing one fails on its own
   * field rather than as a 422 toast.
   */
  it('requires the tenant and the reason code before it will submit', () => {
    configure({ action: 'freeze', tenantId: null });
    const form = fixture.componentInstance.form;

    expect(form.controls.tenantId.hasError('required')).toBe(true);
    expect(form.controls.reasonCode.hasError('required')).toBe(true);

    fixture.componentInstance.submit();
    expect(api.freeze).not.toHaveBeenCalled();
    expect(form.controls.tenantId.touched).toBe(true);
  });

  it('mirrors the server length limits on reason_code and note', () => {
    configure();
    const form = fixture.componentInstance.form;

    form.controls.reasonCode.setValue('x'.repeat(65));
    expect(form.controls.reasonCode.hasError('maxlength')).toBe(true);

    form.controls.note.setValue('x'.repeat(2001));
    expect(form.controls.note.hasError('maxlength')).toBe(true);
  });

  /**
   * `whereUuid('account')` — a non-UUID never reaches the controller, so the
   * pattern check keeps the failure on the field instead of in a bare 404.
   */
  it('rejects an account id that is not a UUID', () => {
    configure();
    const control = fixture.componentInstance.form.controls.accountPublicId;

    control.setValue('1207');
    expect(control.hasError('pattern')).toBe(true);

    control.setValue(ACCOUNT_UUID);
    expect(control.valid).toBe(true);
  });

  it('submits the snake_case body the FormRequest validates', () => {
    configure();
    fill({ note: 'Ticket 8891' });

    fixture.componentInstance.submit();

    expect(api.freeze).toHaveBeenCalledTimes(1);
    const [publicId, payload] = api.freeze.mock.calls[0]!;
    expect(publicId).toBe(ACCOUNT_UUID);
    expect(payload).toEqual({
      tenant_id: 4,
      reason_code: 'AML_REVIEW',
      note: 'Ticket 8891',
    });
  });

  it('suppresses the interceptor global 403 toast — the dialog renders it inline', () => {
    configure();
    fill();

    fixture.componentInstance.submit();

    const options = api.freeze.mock.calls[0]![2] as { context?: HttpContext };
    expect(options?.context).toBeInstanceOf(HttpContext);
    expect(options.context?.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
  });

  it('calls unfreeze, not freeze, when opened for the reverse transition', () => {
    configure({ action: 'unfreeze', tenantId: 4 });
    fill();

    fixture.componentInstance.submit();

    expect(api.unfreeze).toHaveBeenCalledTimes(1);
    expect(api.freeze).not.toHaveBeenCalled();
  });

  it('closes with the lifecycle projection so the caller can refresh the row', () => {
    configure();
    fill();

    fixture.componentInstance.submit();

    expect(toast.success).toHaveBeenCalledWith('wallet.lifecycle.freeze.done');
    expect(dialogRef.close).toHaveBeenCalledWith(lifecycleAccount());
  });

  it('closes with null on cancel so nothing is refreshed', () => {
    configure();
    fixture.componentInstance.close();
    expect(dialogRef.close).toHaveBeenCalledWith(null);
  });

  /**
   * Freeze is allowed only from `ACTIVE` and unfreeze only from `FROZEN`;
   * anything else is a 409 `wallet-state-conflict`. The server message is shown
   * verbatim, a hint naming the required state is added, and the dialog stays
   * open — no sign-out, and no silent close.
   */
  it('keeps a 409 in place, toasts the server message and explains the required state', () => {
    configure(
      { action: 'freeze', tenantId: 4 },
      throwError(
        () =>
          ({
            statusCode: 409,
            message: 'The wallet account is not in a state that allows this transition.',
          }) as ApiError,
      ),
    );
    fill();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    const instance = fixture.componentInstance;
    expect(instance.lastStatus()).toBe(409);
    expect(instance.showConflictHint()).toBe(true);
    expect(instance.conflictHint()).toBe('wallet.lifecycle.conflict.freeze');
    expect(instance.formError()).toContain('not in a state');
    expect(toast.error).toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(instance.busy()).toBe(false);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="wallet-lifecycle-conflict"]')).not.toBeNull();
  });

  it('names the unfreeze precondition in the conflict hint', () => {
    configure({ action: 'unfreeze', tenantId: 4 });
    expect(fixture.componentInstance.conflictHint()).toBe('wallet.lifecycle.conflict.unfreeze');
  });

  /** A wrong (account, tenant) pair is a 404 — deliberately not a 403. */
  it('surfaces a 404 in place rather than closing or signing out', () => {
    configure(
      { action: 'freeze', tenantId: 4 },
      throwError(() => ({ statusCode: 404, message: 'Not found.' }) as ApiError),
    );
    fill();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.lastStatus()).toBe(404);
    expect(fixture.componentInstance.showConflictHint()).toBe(false);
    expect(toast.error).toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  /** A 422 is already attached to its fields; toasting it would duplicate. */
  it('maps a 422 onto its snake_case fields without toasting', () => {
    configure(
      { action: 'freeze', tenantId: 4 },
      throwError(
        () =>
          ({
            statusCode: 422,
            message: 'Validation error.',
            errors: { reason_code: ['The reason code field is required.'] },
          }) as ApiError,
      ),
    );
    fill();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.reasonCode.errors).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});

function lifecycleAccount(): WalletAccountLifecycleResult {
  return {
    public_id: ACCOUNT_UUID,
    status: {
      value: WalletAccountStatus.FROZEN,
      name: 'FROZEN',
      label: 'wallet::app.account-status.frozen',
    },
    frozen_at: '2026-09-04T10:05:00+00:00',
    closing_at: null,
    closed_at: null,
  };
}

function dropdown(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}
