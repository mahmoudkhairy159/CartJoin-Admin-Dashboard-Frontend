import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { CouponsApiService } from '../../services/coupons-api.service';

export interface CouponDeleteDialogData {
  id: number;
  code: string;
}

export type CouponDeleteDialogResult = { kind: 'deleted' } | { kind: 'not-found'; error: ApiError };

/**
 * Coupon-specific destructive confirmation. Unlike the generic confirm action,
 * the mutation runs while this dialog is open so the backend's redeemed-coupon
 * 422 refusal can be rendered in-place without dismissing the operator's context.
 */
@Component({
  selector: 'app-coupon-delete-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    DialogShellComponent,
    MatButtonModule,
    MatDialogContent,
    MatDialogActions,
    TranslatePipe,
  ],
  template: `
    <app-dialog-shell
      class="app-dialog"
      [title]="'coupons.delete.title' | translate"
      closeLabel="dialog.close"
      (closeRequested)="cancel()"
      size="sm"
      tone="danger"
      icon="ri-error-warning-line"
      [busy]="busy()"
    >
      <div mat-dialog-content>
        <p class="mb-0">
          <app-bidi-translate key="coupons.delete.prompt" [params]="{ code: data.code }" />
        </p>
        @if (errorMessage(); as message) {
          <p class="coupon-delete-dialog__error" role="alert" data-testid="coupon-delete-error">
            {{ message }}
          </p>
        }
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="gray action-button action-button--secondary"
          type="button"
          [disabled]="busy()"
          (click)="cancel()"
        >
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
    </app-dialog-shell>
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
      --mdc-filled-button-container-color: var(--appDangerFillColor);
      --mat-button-filled-container-color: var(--appDangerFillColor);
      --mat-button-filled-label-text-color: var(--appOnPrimaryColor);
      --mdc-filled-button-label-text-color: var(--appOnPrimaryColor);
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
