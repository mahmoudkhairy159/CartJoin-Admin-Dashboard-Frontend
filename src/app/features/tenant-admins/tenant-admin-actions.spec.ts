import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { TenantAdminsApiService } from './services/tenant-admins-api.service';
import { createTenantAdminActions } from './tenant-admin-actions';

@Component({ standalone: true, template: '' })
class TenantAdminActionsHost {
  private readonly adminsApi = inject(TenantAdminsApiService);
  readonly actions = createTenantAdminActions(this.adminsApi);
}

describe('createTenantAdminActions', () => {
  let fixture: ComponentFixture<TenantAdminActionsHost>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let adminsApi: { deactivate: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    adminsApi = { deactivate: vi.fn(() => of(undefined)) };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [TenantAdminActionsHost],
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: TenantAdminsApiService, useValue: adminsApi },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TenantAdminActionsHost);
  });

  it('confirms activation as non-destructive and calls the backend toggle endpoint', () => {
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmActivate(
      { id: 9, name: 'Inactive Admin' },
      { onSuccess },
    );

    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'tenantAdmins.lifecycle.activateTitle',
          body: 'tenantAdmins.lifecycle.activatePrompt',
          bodyParams: { name: 'Inactive Admin' },
          confirmLabel: 'tenantAdmins.actions.activate',
        },
      }),
    );
    expect(adminsApi.deactivate).toHaveBeenCalledWith(9);
    expect(toast.success).toHaveBeenCalledWith('tenantAdmins.lifecycle.activateSuccess');
    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
