import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { createConfirmAction } from './confirm-action';
import { ConfirmDialogComponent, ConfirmDialogData } from './confirm-dialog.component';

describe('createConfirmAction', () => {
  let afterClosed$: Subject<boolean | undefined>;
  let open: ReturnType<typeof vi.fn>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    afterClosed$ = new Subject();
    open = vi.fn(() => ({ afterClosed: () => afterClosed$ }));
    toast = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: { open } },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('opens the shared confirm dialog with the given data', () => {
    const data: ConfirmDialogData = {
      title: 'roles.delete.title',
      body: 'roles.delete.body',
      destructive: true,
    };

    makeAction().run(data, () => of('done'), { success: 'roles.delete.success' });

    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.[0]).toBe(ConfirmDialogComponent);
    expect(open.mock.calls[0]?.[1]).toEqual({ data, panelClass: 'app-dialog-panel' });
  });

  it('runs the request and shows the success toast once the dialog confirms', () => {
    const action = vi.fn(() => of('done'));
    const onSuccess = vi.fn();

    makeAction().run({ title: 'roles.delete.title', body: 'roles.delete.body' }, action, {
      success: 'roles.delete.success',
      onSuccess,
    });
    afterClosed$.next(true);

    expect(action).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('roles.delete.success');
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('does nothing when the dialog is cancelled or dismissed', () => {
    const action = vi.fn(() => of('done'));

    makeAction().run({ title: 'roles.delete.title', body: 'roles.delete.body' }, action, {
      success: 'roles.delete.success',
    });
    afterClosed$.next(false);
    afterClosed$.next(undefined);

    expect(action).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('toasts the backend message on a failed request', () => {
    const error: ApiError = { statusCode: 422, message: 'boom' };
    const action = vi.fn(() => throwError(() => error));
    const onError = vi.fn();

    makeAction().run({ title: 'roles.delete.title', body: 'roles.delete.body' }, action, {
      success: 'roles.delete.success',
      onError,
    });
    afterClosed$.next(true);

    expect(onError).toHaveBeenCalledWith(error);
    expect(toast.error).toHaveBeenCalledWith('boom');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('skips the error toast when onError reports the error handled', () => {
    const error: ApiError = { statusCode: 404, message: 'gone' };
    const action = vi.fn(() => throwError(() => error));

    makeAction().run({ title: 'roles.delete.title', body: 'roles.delete.body' }, action, {
      success: 'roles.delete.success',
      onError: () => true,
    });
    afterClosed$.next(true);

    expect(toast.error).not.toHaveBeenCalled();
  });

  function makeAction() {
    return TestBed.runInInjectionContext(() => createConfirmAction());
  }
});
