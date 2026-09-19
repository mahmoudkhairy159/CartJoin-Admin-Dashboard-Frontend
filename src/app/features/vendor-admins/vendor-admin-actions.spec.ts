import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { VendorAdminsApiService } from './services/vendor-admins-api.service';
import { createVendorAdminActions } from './vendor-admin-actions';

@Component({ standalone: true, template: '' })
class VendorAdminActionsHost {
  private readonly adminsApi = inject(VendorAdminsApiService);
  readonly actions = createVendorAdminActions(this.adminsApi);
}

describe('createVendorAdminActions', () => {
  let fixture: ComponentFixture<VendorAdminActionsHost>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let adminsApi: {
    toggleActive: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const admin = { id: 9, name: 'Sam Vendor' };

  beforeEach(async () => {
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    adminsApi = {
      toggleActive: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [VendorAdminActionsHost],
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: VendorAdminsApiService, useValue: adminsApi },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VendorAdminActionsHost);
  });

  it('confirms activation as non-destructive and routes it through the one toggle endpoint', () => {
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmActivate(admin, { onSuccess });

    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'vendorAdmins.lifecycle.activateTitle',
          body: 'vendorAdmins.lifecycle.activatePrompt',
          bodyParams: { name: 'Sam Vendor' },
          confirmLabel: 'vendorAdmins.actions.activate',
        },
      }),
    );
    expect(adminsApi.toggleActive).toHaveBeenCalledWith(9);
    expect(toast.success).toHaveBeenCalledWith('vendorAdmins.lifecycle.activateSuccess');
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('marks deactivation destructive while using the same flip endpoint', () => {
    fixture.componentInstance.actions.confirmDeactivate(admin, { onSuccess: vi.fn() });

    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'vendorAdmins.lifecycle.deactivateTitle',
          body: 'vendorAdmins.lifecycle.deactivatePrompt',
          bodyParams: { name: 'Sam Vendor' },
          confirmLabel: 'vendorAdmins.actions.deactivate',
          destructive: true,
        },
      }),
    );
    expect(adminsApi.toggleActive).toHaveBeenCalledWith(9);
  });

  it('restores a self-deleted account through /restore-account, not the toggle', () => {
    fixture.componentInstance.actions.confirmRestore(admin, { onSuccess: vi.fn() });

    expect(adminsApi.restoreAccount).toHaveBeenCalledWith(9);
    expect(adminsApi.toggleActive).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('vendorAdmins.lifecycle.restoreSuccess');
  });

  it('confirms delete as destructive and calls destroy', () => {
    fixture.componentInstance.actions.confirmDelete(admin, { onSuccess: vi.fn() });

    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'vendorAdmins.delete.title',
          body: 'vendorAdmins.delete.prompt',
          bodyParams: { name: 'Sam Vendor' },
          confirmLabel: 'vendorAdmins.actions.delete',
          destructive: true,
        },
      }),
    );
    expect(adminsApi.destroy).toHaveBeenCalledWith(9);
  });

  it('performs nothing when any confirmation is dismissed', () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(false) });
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmActivate(admin, { onSuccess });
    fixture.componentInstance.actions.confirmDeactivate(admin, { onSuccess });
    fixture.componentInstance.actions.confirmRestore(admin, { onSuccess });
    fixture.componentInstance.actions.confirmDelete(admin, { onSuccess });

    expect(adminsApi.toggleActive).not.toHaveBeenCalled();
    expect(adminsApi.restoreAccount).not.toHaveBeenCalled();
    expect(adminsApi.destroy).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('toasts a failure and leaves the caller to refetch rather than assuming a new state', () => {
    adminsApi.toggleActive.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmDeactivate(admin, { onSuccess });

    expect(toast.error).toHaveBeenCalledWith('errors.server');
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
