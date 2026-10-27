import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { UsersApiService } from './services/users-api.service';
import { createUserActions } from './user-actions';

@Component({ standalone: true, template: '' })
class UserActionsHost {
  private readonly usersApi = inject(UsersApiService);
  readonly actions = createUserActions(this.usersApi);
}

describe('createUserActions', () => {
  let fixture: ComponentFixture<UserActionsHost>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let usersApi: {
    toggleActive: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    usersApi = {
      toggleActive: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [UserActionsHost],
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: UsersApiService, useValue: usersApi },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserActionsHost);
  });

  it('confirms the toggle as a single explicit state-flip, never a labelled deactivate', () => {
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmToggleActive(
      { id: 9, name: 'Jane Shopper' },
      { onSuccess },
    );

    expect(dialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: {
          title: 'users.lifecycle.toggleTitle',
          body: 'users.lifecycle.togglePrompt',
          bodyParams: { name: 'Jane Shopper' },
          confirmLabel: 'users.actions.toggleActive',
        },
      }),
    );
    expect(usersApi.toggleActive).toHaveBeenCalledWith(9);
    expect(toast.success).toHaveBeenCalledWith('users.lifecycle.toggleSuccess');
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('routes restore-account through POST and reports the success toast', () => {
    const onSuccess = vi.fn();

    fixture.componentInstance.actions.confirmRestore(
      { id: 9, name: 'Jane Shopper' },
      { onSuccess },
    );

    expect(usersApi.restoreAccount).toHaveBeenCalledWith(9);
    expect(toast.success).toHaveBeenCalledWith('users.lifecycle.restoreSuccess');
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('confirms deletion as destructive and swallows the 404 already handled upstream', () => {
    const onError = vi.fn(() => false);
    usersApi.destroy.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'not found' })),
    );

    fixture.componentInstance.actions.confirmDelete(
      { id: 9, name: 'Jane Shopper' },
      { onSuccess: vi.fn(), onError },
    );

    expect(usersApi.destroy).toHaveBeenCalledWith(9);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
  });
});
