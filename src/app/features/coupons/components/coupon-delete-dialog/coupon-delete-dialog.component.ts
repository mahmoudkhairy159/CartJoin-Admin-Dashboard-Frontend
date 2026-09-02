import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { CouponsApiService } from '../../services/coupons-api.service';

export interface CouponDeleteDialogData {
  id: number;
  code: string;
}

export type CouponDeleteDialogResult =
  | { kind: 'deleted' }
  | { kind: 'not-found'; error: ApiError };

/**
 * Coupon-specific destructive confirmation. Unlike the generic confirm action,
 * the mutation runs while this dialog is open so the backend's redeemed-coupon
 * 422 refusal can be rendered in-place without dismissing the operator's context.
 */
@Component({
  selector: 'app-coupon-delete-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogTitle, MatDialogContent, MatDialogActions, TranslatePipe],
  template: `
    <div class="create-dialog-box app-dialog">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">{{ 'coupons.delete.title' | translate }}</h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [disabled]="busy()"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="cancel()"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <div mat-dialog-content>
        <p class="mb-0">{{ 'coupons.delete.prompt' | translate: { code: data.code } }}</p>
        @if (errorMessage(); as message) {
          <p class="coupon-delete-dialog__error" role="alert" data-testid="coupon-delete-error">
            {{ message }}
          </p>
        }
      </div>

      <mat-dialog-actions align="end">
        <button mat-flat-button class="gray" type="button" [disabled]="busy()" (click)="cancel()">
          {{ 'dialog.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="tagus app-dialog__destructive"
          type="button"
          [disabled]="busy()"
          (click)="confirm()"
        >
          {{ (busy() ? 'coupons.delete.deleting' : 'coupons.actions.delete') | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .coupon-delete-dialog__error {
      margin-block: 16px 0;
      padding: 12px 14px;
      border-radius: 8px;
      color: var(--dangerColor);
      background: color-mix(in srgb, var(--dangerColor) 10%, transparent);
    }

    .app-dialog .mat-mdc-unelevated-button.app-dialog__destructive {
      --mdc-filled-button-container-color: var(--dangerColor);
      --mat-button-filled-container-color: var(--dangerColor);
    }
  `,
})
export class CouponDeleteDialogComponent {
  readonly data = inject<CouponDeleteDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(CouponsApiService);
  private readonly dialogRef = inject(
    MatDialogRef<CouponDeleteDialogComponent, CouponDeleteDialogResult | undefined>,
  );
  private readonly destroyRef = inject(DestroyRef);

  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);

  confirm(): void {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);
    this.api
      .destroy(this.data.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.dialogRef.close({ kind: 'deleted' }),
        error: (error: ApiError) => {
          this.busy.set(false);
          if (error.statusCode === 404) {
            this.dialogRef.close({ kind: 'not-found', error });
            return;
          }
          // The redeemed-coupon 422 has no field map. Keep the dialog open and
          // show its domain message here rather than sending it to a form mapper.
          this.errorMessage.set(error.message || 'errors.generic');
        },
      });
  }

  cancel(): void {
    if (!this.busy()) {
      this.dialogRef.close();
    }
  }
}
