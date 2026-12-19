import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { VendorPayoutAccount } from '@domain/models/vendor-payout-account.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';
import {
  VendorPayoutAccountDialogComponent,
  VendorPayoutAccountDialogData,
} from './vendor-payout-account-dialog.component';

describe('VendorPayoutAccountDialogComponent', () => {
  let fixture: ComponentFixture<VendorPayoutAccountDialogComponent>;
  let accountsApi: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  let tenantsApi: { listApprovedForVendorDropdown: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let data: VendorPayoutAccountDialogData;

  beforeEach(() => {
    accountsApi = { create: vi.fn(() => of(undefined)), update: vi.fn(() => of(undefined)) };
    tenantsApi = { listApprovedForVendorDropdown: vi.fn(() => of(undefined)) };
    dialogRef = { close: vi.fn() };
    toast = { success: vi.fn(), error: vi.fn() };
    data = { vendorId: 7, vendorName: 'Acme', account: null };
  });

  async function create(grants: string[] = ['vendor-payout-accounts.verify']): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorPayoutAccountDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: VendorPayoutAccountsApiService, useValue: accountsApi },
          { provide: TenantsApiService, useValue: tenantsApi },
          { provide: MatDialogRef, useValue: dialogRef },
          { provide: ToastService, useValue: toast },
          { provide: MAT_DIALOG_DATA, useValue: data },
        ],
      })
      .compileComponents();

    signInWith(grants as never);
    fixture = TestBed.createComponent(VendorPayoutAccountDialogComponent);
    fixture.detectChanges();
  }

  it('preselects the sole approved tenant without marking the field touched', async () => {
    tenantsApi.listApprovedForVendorDropdown.mockReturnValue(
      of({
        items: [{ id: 11, name: 'Northstar' }],
        pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
      }),
    );
    await create();
    expect(fixture.componentInstance.form.controls.tenant_id.value).toBe(11);
    expect(fixture.componentInstance.form.controls.tenant_id.touched).toBe(false);
  });

  it('does not show Required before touch or submit', async () => {
    await create();
    expect(fixture.nativeElement.textContent).not.toContain('validation.required');
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('validation.required');
  });

  it('requires a tenant, a provider and a reference', async () => {
    await create();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.tenant_id.hasError('required')).toBe(true);
    expect(fixture.componentInstance.form.controls.provider.hasError('required')).toBe(true);
    expect(
      fixture.componentInstance.form.controls.external_account_reference.hasError('required'),
    ).toBe(true);
    expect(accountsApi.create).not.toHaveBeenCalled();
  });

  it('creates with the fixed vendor and the chosen tenant', async () => {
    await create();
    fillValid();

    fixture.componentInstance.submit();

    expect(accountsApi.create).toHaveBeenCalledWith(
      {
        vendor_id: 7,
        tenant_id: 11,
        provider: 'stripe',
        external_account_reference: 'acct_123',
      },
      expect.anything(),
    );
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('loads only approved tenants for the fixed vendor in the tenant picker', async () => {
    await create();

    fixture.componentInstance
      .tenantSource({ search: 'central', per_page: 15, page: 2 })
      .subscribe();

    expect(tenantsApi.listApprovedForVendorDropdown).toHaveBeenCalledWith(
      7,
      'central',
      15,
      2,
      undefined,
      undefined,
    );
  });

  it('trims the provider and reference before sending them', async () => {
    await create();
    fillValid();
    fixture.componentInstance.form.patchValue({
      provider: '  stripe  ',
      external_account_reference: '  acct_123  ',
    });

    fixture.componentInstance.submit();

    const payload = accountsApi.create.mock.calls[0]?.[0];
    expect(payload.provider).toBe('stripe');
    expect(payload.external_account_reference).toBe('acct_123');
  });

  it('maps the composite-unique 422 on vendor_id onto the tenant field the operator can change', async () => {
    await create();
    fillValid();
    accountsApi.create.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'invalid',
        errors: { vendor_id: ['This vendor already has an account for that tenant.'] },
      })),
    );

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.tenant_id.hasError('api')).toBe(true);
    expect(dialogRef.close).not.toHaveBeenCalledWith(true);
  });

  it('surfaces the message-only duplicate 422 as the form summary', async () => {
    await create();
    fillValid();
    accountsApi.create.mockReturnValueOnce(
      throwError(() => ({ statusCode: 422, message: 'Duplicate payout account.' })),
    );

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.formError()).toBe('Duplicate payout account.');
  });

  it('reserves verification for its dedicated workflow regardless of grants', async () => {
    await create(['vendor-payout-accounts.create', 'vendor-payout-accounts.verify']);

    expect(query('[data-testid="vendor-payout-verified"]')).toBeNull();
  });

  describe('edit', () => {
    beforeEach(() => {
      data = { vendorId: 7, vendorName: 'Acme', account: existingAccount() };
    });

    it('pre-fills from the unmasked single-record payload', async () => {
      await create();

      const value = fixture.componentInstance.form.getRawValue();
      expect(value.tenant_id).toBe(11);
      expect(value.provider).toBe('stripe');
      // The full reference, not the masked list form.
      expect(value.external_account_reference).toBe('acct_1234567890');
      expect(value).not.toHaveProperty('is_verified');
    });

    it('updates the existing record rather than creating a second one', async () => {
      await create();

      fixture.componentInstance.submit();

      expect(accountsApi.update).toHaveBeenCalledWith(3, expect.anything(), expect.anything());
      expect(accountsApi.update.mock.calls[0]?.[1]).not.toHaveProperty('is_verified');
      expect(accountsApi.create).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('vendorPayoutAccounts.dialog.updated');
    });
  });

  it('closes with false when dismissed', async () => {
    await create();

    fixture.componentInstance.close();

    expect(dialogRef.close).toHaveBeenCalledWith(false);
  });

  function fillValid(): void {
    fixture.componentInstance.form.setValue({
      tenant_id: 11,
      provider: 'stripe',
      external_account_reference: 'acct_123',
    });
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});

function existingAccount(): VendorPayoutAccount {
  return {
    id: 3,
    vendor_id: 7,
    tenant_id: 11,
    provider: 'stripe',
    external_account_reference: 'acct_1234567890',
    is_verified: true,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
  };
}
