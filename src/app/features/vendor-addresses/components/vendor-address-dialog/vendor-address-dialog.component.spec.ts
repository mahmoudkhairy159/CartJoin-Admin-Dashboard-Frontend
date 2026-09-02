import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { VendorAddress } from '@domain/models/vendor-address.model';
import { provideGeoLookupStub } from '../../../../../testing/reference-data.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorAddressesApiService } from '../../services/vendor-addresses-api.service';
import {
  VendorAddressDialogComponent,
  VendorAddressDialogData,
} from './vendor-address-dialog.component';

describe('VendorAddressDialogComponent', () => {
  let fixture: ComponentFixture<VendorAddressDialogComponent>;
  let addressesApi: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let data: VendorAddressDialogData;

  beforeEach(() => {
    addressesApi = { create: vi.fn(() => of(undefined)), update: vi.fn(() => of(undefined)) };
    dialogRef = { close: vi.fn() };
    toast = { success: vi.fn(), error: vi.fn() };
    data = { vendorId: 7, vendorName: 'Acme', address: null };
  });

  async function create(): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorAddressDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          provideGeoLookupStub(),
          { provide: VendorAddressesApiService, useValue: addressesApi },
          { provide: MatDialogRef, useValue: dialogRef },
          { provide: ToastService, useValue: toast },
          { provide: MAT_DIALOG_DATA, useValue: data },
        ],
      })
      .compileComponents();

    fixture = TestBed.createComponent(VendorAddressDialogComponent);
    fixture.detectChanges();
  }

  it('creates with nothing filled in, because every field but the vendor is nullable', async () => {
    await create();

    fixture.componentInstance.submit();

    expect(addressesApi.create).toHaveBeenCalledOnce();
    expect(addressesApi.create.mock.calls[0]?.[0].vendor_id).toBe(7);
  });

  it('sends blank text fields as null rather than empty strings', async () => {
    await create();

    fixture.componentInstance.submit();

    const payload = addressesApi.create.mock.calls[0]?.[0];
    expect(payload.line1).toBeNull();
    expect(payload.line2).toBeNull();
    expect(payload.postal_code).toBeNull();
    expect(payload.phone).toBeNull();
  });

  it('sends the filled address fields, trimmed', async () => {
    await create();
    fixture.componentInstance.form.patchValue({
      type: VendorAddressType.WAREHOUSE,
      line1: '  1 Market St  ',
      postal_code: '12345',
      phone: '+201234567890',
    });

    fixture.componentInstance.submit();

    expect(addressesApi.create.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        vendor_id: 7,
        type: VendorAddressType.WAREHOUSE,
        line1: '1 Market St',
        postal_code: '12345',
        phone: '+201234567890',
      }),
    );
  });

  it('always sends the three geography ids, null included, so a level can be cleared', async () => {
    await create();

    const payload = addressesApi.create.mock.calls.length
      ? addressesApi.create.mock.calls[0]?.[0]
      : (fixture.componentInstance.submit(), addressesApi.create.mock.calls[0]?.[0]);

    expect(payload).toHaveProperty('country_id');
    expect(payload).toHaveProperty('state_id');
    expect(payload).toHaveProperty('city_id');
  });

  it('never sends a tenant_id from this surface — the tab is vendor-scoped', async () => {
    await create();

    fixture.componentInstance.submit();

    expect(addressesApi.create.mock.calls[0]?.[0]).not.toHaveProperty('tenant_id');
  });

  it('rejects an over-long address line before any request', async () => {
    await create();
    fixture.componentInstance.form.controls.line1.setValue('x'.repeat(501));

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.line1.hasError('maxlength')).toBe(true);
    expect(addressesApi.create).not.toHaveBeenCalled();
  });

  describe('edit', () => {
    beforeEach(() => {
      data = { vendorId: 7, vendorName: 'Acme', address: existingAddress() };
    });

    it('pre-fills every stored field', async () => {
      await create();

      const value = fixture.componentInstance.form.getRawValue();
      expect(value.type).toBe(VendorAddressType.LEGAL);
      expect(value.line1).toBe('1 Market St');
      expect(value.line2).toBe('Suite 5');
      expect(value.postal_code).toBe('12345');
      expect(value.phone).toBe('+201234567890');
      expect(value.country_id).toBe(20);
    });

    it('re-sends vendor_id on update, which the request requires on both verbs', async () => {
      await create();

      fixture.componentInstance.submit();

      expect(addressesApi.update).toHaveBeenCalledWith(
        9,
        expect.objectContaining({ vendor_id: 7 }),
        expect.anything(),
      );
      expect(toast.success).toHaveBeenCalledWith('vendorAddresses.dialog.updated');
    });

    it('maps a 422 onto the matching control', async () => {
      await create();
      addressesApi.update.mockReturnValueOnce(
        throwError(() => ({
          statusCode: 422,
          message: 'invalid',
          errors: { line1: ['Too long.'] },
        })),
      );

      fixture.componentInstance.submit();

      expect(fixture.componentInstance.form.controls.line1.hasError('api')).toBe(true);
      expect(dialogRef.close).not.toHaveBeenCalledWith(true);
    });
  });

  it('closes with false when dismissed', async () => {
    await create();

    fixture.componentInstance.close();

    expect(dialogRef.close).toHaveBeenCalledWith(false);
  });
});

function existingAddress(): VendorAddress {
  return {
    id: 9,
    vendor_id: 7,
    tenant_id: null,
    type: VendorAddressType.LEGAL,
    country_id: 20,
    state_id: 30,
    city_id: 40,
    line1: '1 Market St',
    line2: 'Suite 5',
    postal_code: '12345',
    phone: '+201234567890',
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
  };
}
