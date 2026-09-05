import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { map } from 'rxjs';

import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';

/**
 * Warns before leaving the reconciliation screen while a run is in flight.
 *
 * This deliberately does **not** reuse the shared `unsavedChangesGuard`: that
 * guard's copy is fixed to "Discard unsaved changes?", which is the wrong
 * mental model here. Nothing is unsaved and leaving does not cancel anything —
 * `GET /loyalty/reconciliation` is a synchronous server-side job that keeps
 * running and keeps writing `loyalty_risk_alerts` rows (Constraint 4). What the
 * operator actually loses is the **only report of what it found**: the payload
 * is never persisted, there is no job id to come back to, and re-running to see
 * it again would re-execute the whole job and can resolve alerts a human was
 * mid-investigation on.
 *
 * The component's `hasUnsavedChanges()` is reused as the "is a run in flight"
 * predicate so the shared `CanLeaveWithUnsavedChanges` contract still applies
 * and no shared file had to change. `beforeunload` on the component covers the
 * browser-level half (reload, tab close).
 */
export const loyaltyReconciliationLeaveGuard: CanDeactivateFn<CanLeaveWithUnsavedChanges> = (
  component,
) => {
  if (!component.hasUnsavedChanges()) {
    return true;
  }

  // A Material dialog rather than `window.confirm`: the native prompt cannot be
  // translated and is not RTL-aware.
  return inject(MatDialog)
    .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      data: {
        title: 'loyalty.reconciliation.leave.title',
        body: 'loyalty.reconciliation.leave.body',
        confirmLabel: 'loyalty.reconciliation.leave.leave',
        cancelLabel: 'loyalty.reconciliation.leave.stay',
        destructive: true,
      },
    })
    .afterClosed()
    .pipe(map((confirmed) => confirmed === true));
};
