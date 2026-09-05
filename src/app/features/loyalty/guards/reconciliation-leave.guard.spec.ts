import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Observable, of } from 'rxjs';

import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { loyaltyReconciliationLeaveGuard } from './reconciliation-leave.guard';

describe('loyaltyReconciliationLeaveGuard', () => {
  const dialog = { open: vi.fn() };

  const run = (running: boolean): boolean | Observable<boolean> =>
    runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
      loyaltyReconciliationLeaveGuard(
        { hasUnsavedChanges: () => running },
        {} as never,
        {} as never,
        {} as never,
      ),
    ) as boolean | Observable<boolean>;

  beforeEach(() => {
    dialog.open.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: MatDialog, useValue: dialog }],
    });
  });

  /**
   * The idle, running-finished and never-run screens are all free to leave.
   * Prompting there would train the operator to dismiss the one prompt that
   * matters.
   */
  it('leaves without prompting when no run is in flight', () => {
    expect(run(false)).toBe(true);
    expect(dialog.open).not.toHaveBeenCalled();
  });

  /**
   * Constraint 4: leaving does not cancel anything — `GET
   * /loyalty/reconciliation` is a synchronous server-side job that keeps
   * writing `loyalty_risk_alerts` rows. What is lost is the only report of
   * what it found, and re-running to see it again re-executes the whole job.
   * The copy must say that, not "discard unsaved changes?".
   */
  it('warns with loyalty copy about a lost report, not about unsaved changes', () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });

    (run(true) as Observable<boolean>).subscribe();

    expect(dialog.open).toHaveBeenCalledTimes(1);
    const [component, config] = dialog.open.mock.calls[0]!;
    expect(component).toBe(ConfirmDialogComponent);
    expect(config.data).toEqual({
      title: 'loyalty.reconciliation.leave.title',
      body: 'loyalty.reconciliation.leave.body',
      confirmLabel: 'loyalty.reconciliation.leave.leave',
      cancelLabel: 'loyalty.reconciliation.leave.stay',
      destructive: true,
    });
    expect(JSON.stringify(config.data)).not.toContain('dialog.unsavedChanges');
  });

  /** A translatable, RTL-aware Material dialog — never the native prompt. */
  it('confirms through a Material dialog rather than window.confirm', () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });

    let result: boolean | undefined;
    (run(true) as Observable<boolean>).subscribe((value) => (result = value));

    expect(result).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('keeps the operator on the page when the dialog is dismissed', () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });

    let result: boolean | undefined;
    (run(true) as Observable<boolean>).subscribe((value) => (result = value));

    expect(result).toBe(false);
  });

  it('keeps the operator on the page when the dialog is cancelled', () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(false) });

    let result: boolean | undefined;
    (run(true) as Observable<boolean>).subscribe((value) => (result = value));

    expect(result).toBe(false);
  });

  /**
   * The guard reports on the run; it must never try to stop it. There is no
   * cancel endpoint, and unsubscribing would only hide the result the
   * operator is being warned about.
   */
  it('does not attempt to cancel the run either way', () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });
    const component = { hasUnsavedChanges: vi.fn(() => true) };

    runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
      loyaltyReconciliationLeaveGuard(component, {} as never, {} as never, {} as never),
    );

    expect(Object.keys(component)).toEqual(['hasUnsavedChanges']);
    expect(component.hasUnsavedChanges).toHaveBeenCalledTimes(1);
  });
});
