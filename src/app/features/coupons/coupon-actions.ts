import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  CouponDeleteDialogComponent,
  CouponDeleteDialogData,
  CouponDeleteDialogResult,
} from './components/coupon-delete-dialog/coupon-delete-dialog.component';

export interface CouponActionTarget {
  id: number;
  code: string;
}

export interface CouponMutations {
  destroy(id: number): Observable<unknown>;
}

export interface CouponActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared delete behaviour for coupon list/detail. The mutation is owned by a
 * coupon-specific confirm dialog so a redeemed-coupon 422 remains visible in
 * that open dialog and never passes through a form-field mapper.
 */
export function createCouponActions(_api: CouponMutations) {
  const dialog = inject(MatDialog);
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const deletingId = signal<number | null>(null);

  return {
    deletingId: deletingId.asReadonly(),

    confirmDelete(target: CouponActionTarget, outcome: CouponActionOutcome): void {
      deletingId.set(target.id);
      dialog
        .open<
          CouponDeleteDialogComponent,
          CouponDeleteDialogData,
          CouponDeleteDialogResult | undefined
        >(CouponDeleteDialogComponent, { data: target, disableClose: true })
        .afterClosed()
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe((result) => {
          deletingId.set(null);
          if (result?.kind === 'deleted') {
            toast.success('coupons.delete.success');
            outcome.onSuccess();
            return;
          }
          if (result?.kind === 'not-found') {
            if (outcome.onError?.(result.error) !== true) {
              toast.error(result.error.message);
            }
          }
        });
    },
  };
}
