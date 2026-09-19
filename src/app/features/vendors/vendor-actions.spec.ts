import { Component, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { TypeToConfirmDialogComponent } from '@shared/components/type-to-confirm-dialog/type-to-confirm-dialog.component';
import { VendorsApiService } from './services/vendors-api.service';
import { createVendorActions } from './vendor-actions';

@Component({ standalone: true, template: '' })
class VendorActionsHost {
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly i18n = inject(I18nService);
  readonly actions = createVendorActions(this.vendorsApi, this.i18n);
}

describe('createVendorActions', () => {
  let fixture: ComponentFixture<VendorActionsHost>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let vendorsApi: { destroy: ReturnType<typeof vi.fn>; toggleActive: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const vendor = { id: 7, name: 'Acme', is_active: 1 as const };

  beforeEach(async () => {
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    vendorsApi = {
      destroy: vi.fn(() => of(undefined)),
      toggleActive: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [VendorActionsHost],
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: VendorsApiService, useValue: vendorsApi },
        { provide: ToastService, useValue: toast },
        {
          provide: I18nService,
          // `translatedComputed` re-reads `catalogueVersion` so labels refresh
          // on a language switch; the stub needs it to be a signal.
          useValue: { instant: (key: string) => key, catalogueVersion: signal(0) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VendorActionsHost);
  });

  it('requires the vendor name to be typed before deleting, because delete cascades unguarded', () => {
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmDelete(vendor, { onSuccess });

    expect(dialog.open).toHaveBeenCalledWith(
      TypeToConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'vendors.delete.title',
          prompt: 'vendors.delete.prompt',
          expectedValue: 'Acme',
          confirmLabel: 'vendors.actions.delete',
        },
      }),
    );
    expect(vendorsApi.destroy).toHaveBeenCalledWith(7);
    expect(toast.success).toHaveBeenCalledWith('vendors.delete.success');
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('does not delete when the dialog is dismissed', () => {
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmDelete(vendor, { onSuccess });

    expect(vendorsApi.destroy).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('confirms the toggle by naming the state the record will land in', () => {
    fixture.componentInstance.actions.confirmToggleActive(vendor, mouseEvent(), {
      onSuccess: vi.fn(),
    });

    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'vendors.statusActions.toggle.title',
          body: 'vendors.statusActions.toggle.body',
          // Active now, so the prompt promises "inactive".
          bodyParams: { name: 'Acme', state: 'vendors.status.inactive' },
          confirmLabel: 'vendors.actions.toggleActive',
        },
      }),
    );
    expect(vendorsApi.toggleActive).toHaveBeenCalledWith(7);
  });

  it('suppresses the browser default so the switch never renders optimistically', () => {
    const event = mouseEvent();

    fixture.componentInstance.actions.confirmToggleActive(vendor, event, { onSuccess: vi.fn() });

    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it('refuses a second toggle while one is in flight, then re-arms once it settles', () => {
    const inFlight = new Subject<undefined>();
    vendorsApi.toggleActive.mockReturnValueOnce(inFlight.asObservable());

    fixture.componentInstance.actions.confirmToggleActive(vendor, mouseEvent(), {
      onSuccess: vi.fn(),
    });
    expect(fixture.componentInstance.actions.togglingId()).toBe(7);

    fixture.componentInstance.actions.confirmToggleActive(vendor, mouseEvent(), {
      onSuccess: vi.fn(),
    });
    expect(vendorsApi.toggleActive).toHaveBeenCalledTimes(1);

    inFlight.next(undefined);
    inFlight.complete();
    expect(fixture.componentInstance.actions.togglingId()).toBeNull();

    fixture.componentInstance.actions.confirmToggleActive(vendor, mouseEvent(), {
      onSuccess: vi.fn(),
    });
    expect(vendorsApi.toggleActive).toHaveBeenCalledTimes(2);
  });

  it('clears the in-flight guard when the toggle fails and toasts the error', () => {
    vendorsApi.toggleActive.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );

    fixture.componentInstance.actions.confirmToggleActive(vendor, mouseEvent(), {
      onSuccess: vi.fn(),
    });

    expect(fixture.componentInstance.actions.togglingId()).toBeNull();
    expect(toast.error).toHaveBeenCalledWith('errors.server');
  });

  it('lets the caller swallow a 404 so a deleted record becomes a not-found state, not a toast', () => {
    vendorsApi.destroy.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'gone' })),
    );
    const onError = vi.fn(() => true);

    fixture.componentInstance.actions.confirmDelete(vendor, { onSuccess: vi.fn(), onError });

    expect(onError).toHaveBeenCalledWith({ statusCode: 404, message: 'gone' });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('promises "active" when the record is currently inactive', () => {
    const inactive = { ...vendor, is_active: 0 as const };

    expect(fixture.componentInstance.actions.resultingStateLabel(inactive)).toBe(
      'vendors.status.active',
    );
  });
});

function mouseEvent() {
  return { preventDefault: vi.fn() } as unknown as MouseEvent & {
    preventDefault: ReturnType<typeof vi.fn>;
  };
}
