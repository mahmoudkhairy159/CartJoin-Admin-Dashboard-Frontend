import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { ShippingProvidersApiService } from './services/shipping-providers-api.service';
import { createShippingProviderActions } from './shipping-provider-actions';

@Component({ standalone: true, template: '' })
class ShippingProviderActionsHost {
  private readonly api = inject(ShippingProvidersApiService);
  readonly actions = createShippingProviderActions(this.api);
}

describe('createShippingProviderActions', () => {
  let fixture: ComponentFixture<ShippingProviderActionsHost>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let api: { destroy: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    api = { destroy: vi.fn(() => of(undefined)) };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ShippingProviderActionsHost],
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: ShippingProvidersApiService, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ShippingProviderActionsHost);
  });

  it('confirms deletion as destructive and calls destroy on confirmation', () => {
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmDelete(
      { id: 7, code: 'manual', name: 'Manual carrier' },
      { onSuccess },
    );

    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'shippingProviders.delete.title',
          body: 'shippingProviders.delete.prompt',
          bodyParams: { code: 'manual', name: 'Manual carrier' },
          confirmLabel: 'shippingProviders.actions.delete',
          destructive: true,
        },
      }),
    );
    expect(api.destroy).toHaveBeenCalledWith(7);
    expect(toast.success).toHaveBeenCalledWith('shippingProviders.delete.success');
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('lets the caller intercept a failure (e.g. SHIPPROV-OPEN-2 500-as-vanished) and suppress the toast', () => {
    const error: ApiError = { statusCode: 500, message: 'Something went wrong' };
    api.destroy.mockReturnValue(throwError(() => error));
    const onSuccess = vi.fn();
    const onError = vi.fn(() => true);

    fixture.componentInstance.actions.confirmDelete(
      { id: 7, code: 'manual', name: 'Manual carrier' },
      { onSuccess, onError },
    );

    expect(onError).toHaveBeenCalledWith(error);
    expect(toast.error).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('falls back to a generic error toast when the caller does not handle the failure', () => {
    const error: ApiError = { statusCode: 500, message: 'Something went wrong' };
    api.destroy.mockReturnValue(throwError(() => error));

    fixture.componentInstance.actions.confirmDelete(
      { id: 7, code: 'manual', name: 'Manual carrier' },
      { onSuccess: vi.fn() },
    );

    expect(toast.error).toHaveBeenCalledWith('Something went wrong');
  });
});
