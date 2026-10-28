import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import {
  createResourceActions,
  ResourceActionConfig,
  ResourceActionTarget,
  ResourceActions,
} from './resource-actions';

interface CouponTarget extends ResourceActionTarget {
  code: string;
}

describe('createResourceActions', () => {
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

  it('confirmDelete opens the destructive confirm dialog and destroys the target id on confirm', () => {
    const destroy = vi.fn(() => of(undefined));
    const outcome = { onSuccess: vi.fn() };
    const actions = makeActions({ i18nPrefix: 'brands', mutations: { destroy } });

    actions.confirmDelete({ id: 7, label: 'Acme' }, outcome);

    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.[0]).toBe(ConfirmDialogComponent);
    expect(open.mock.calls[0]?.[1]?.data).toEqual({
      title: 'brands.delete.title',
      body: 'brands.delete.prompt',
      bodyParams: { name: 'Acme' },
      confirmLabel: 'brands.actions.delete',
      destructive: true,
    });

    afterClosed$.next(true);

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledWith(7);
    expect(toast.success).toHaveBeenCalledWith('brands.delete.success');
    expect(outcome.onSuccess).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('confirmDelete does nothing when the dialog is cancelled', () => {
    const destroy = vi.fn(() => of(undefined));
    const outcome = { onSuccess: vi.fn() };
    const actions = makeActions({ i18nPrefix: 'brands', mutations: { destroy } });

    actions.confirmDelete({ id: 7, label: 'Acme' }, outcome);
    afterClosed$.next(false);

    expect(destroy).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(outcome.onSuccess).not.toHaveBeenCalled();
  });

  it('defaults the prompt params to the label, falling back to #id', () => {
    const actions = makeActions({
      i18nPrefix: 'brands',
      mutations: { destroy: vi.fn(() => of(undefined)) },
    });

    actions.confirmDelete({ id: 7, label: 'Acme' }, { onSuccess: vi.fn() });
    expect(open.mock.calls[0]?.[1]?.data).toMatchObject({ bodyParams: { name: 'Acme' } });

    actions.confirmDelete({ id: 7, label: null }, { onSuccess: vi.fn() });
    expect(open.mock.calls[1]?.[1]?.data).toMatchObject({ bodyParams: { name: '#7' } });
  });

  it('lets a resource hook build its own prompt params', () => {
    const actions = makeActions<CouponTarget>({
      i18nPrefix: 'coupons',
      mutations: { destroy: vi.fn(() => of(undefined)) },
      deleteBodyParams: (coupon) => ({ code: coupon.code }),
    });

    actions.confirmDelete({ id: 3, label: 'Welcome', code: 'WELCOME10' }, { onSuccess: vi.fn() });

    expect(open.mock.calls[0]?.[1]?.data).toMatchObject({ bodyParams: { code: 'WELCOME10' } });
  });

  it('toggleActive flips in place and toasts the toggle success key', () => {
    const toggleActive = vi.fn(() => of(undefined));
    const outcome = { onSuccess: vi.fn() };
    const actions = makeActions({
      i18nPrefix: 'brands',
      mutations: { destroy: vi.fn(), toggleActive },
    });

    actions.toggleActive({ id: 3, label: 'Acme', is_active: 1 }, outcome);

    expect(toggleActive).toHaveBeenCalledTimes(1);
    expect(toggleActive).toHaveBeenCalledWith(3);
    expect(actions.togglingId()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('brands.toggle.success');
    expect(outcome.onSuccess).toHaveBeenCalledTimes(1);
  });

  it('ignores a second toggle while the first is still in flight', () => {
    const pending = new Subject<void>();
    const toggleActive = vi.fn(() => pending);
    const actions = makeActions({
      i18nPrefix: 'brands',
      mutations: { destroy: vi.fn(), toggleActive },
    });
    const first = { onSuccess: vi.fn() };
    const second = { onSuccess: vi.fn() };

    actions.toggleActive({ id: 3, label: 'Acme' }, first);
    actions.toggleActive({ id: 4, label: 'Beta' }, second);

    expect(toggleActive).toHaveBeenCalledTimes(1);
    expect(actions.togglingId()).toBe(3);

    pending.next();

    expect(actions.togglingId()).toBeNull();
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(first.onSuccess).toHaveBeenCalledTimes(1);
    expect(second.onSuccess).not.toHaveBeenCalled();
  });

  it('toasts the backend message when a toggle fails and clears the in-flight id', () => {
    const error: ApiError = { statusCode: 422, message: 'boom' };
    const toggleActive = vi.fn(() => throwError(() => error));
    const onError = vi.fn();
    const actions = makeActions({
      i18nPrefix: 'brands',
      mutations: { destroy: vi.fn(), toggleActive },
    });

    actions.toggleActive({ id: 3, label: 'Acme' }, { onSuccess: vi.fn(), onError });

    expect(actions.togglingId()).toBeNull();
    expect(onError).toHaveBeenCalledWith(error);
    expect(toast.error).toHaveBeenCalledWith('boom');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('suppresses the toggle error toast when onError reports the error handled', () => {
    const error: ApiError = { statusCode: 404, message: 'gone' };
    const toggleActive = vi.fn(() => throwError(() => error));
    const actions = makeActions({
      i18nPrefix: 'brands',
      mutations: { destroy: vi.fn(), toggleActive },
    });

    actions.toggleActive({ id: 3, label: 'Acme' }, { onSuccess: vi.fn(), onError: () => true });

    expect(actions.togglingId()).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('makes toggleActive a no-op on delete-only resources', () => {
    const outcome = { onSuccess: vi.fn() };
    const actions = makeActions({
      i18nPrefix: 'brands',
      mutations: { destroy: vi.fn(() => of(undefined)) },
    });

    actions.toggleActive({ id: 3, label: 'Acme' }, outcome);

    expect(actions.togglingId()).toBeNull();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(outcome.onSuccess).not.toHaveBeenCalled();
  });

  function makeActions<T extends ResourceActionTarget = ResourceActionTarget>(
    config: ResourceActionConfig<T>,
  ): ResourceActions<T> {
    return TestBed.runInInjectionContext(() => createResourceActions<T>(config));
  }
});
