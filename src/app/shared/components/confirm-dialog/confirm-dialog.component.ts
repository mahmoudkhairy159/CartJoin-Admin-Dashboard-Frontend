import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
} from '@angular/material/dialog';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { TranslatePipe } from '@ngx-translate/core';

export interface ConfirmDialogData {
  title: string;
  body: string;
  /** Interpolation params for the body key, when the copy names a record ({{name}}…). */
  bodyParams?: Record<string, unknown>;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

/**
 * Generic confirmation dialog in Tagus's `.create-dialog-box` chrome: title
 * row with close button, body, and a right-aligned button row
 * (`mat-flat-button.gray` cancel + `.tagus` confirm; destructive confirms use
 * Tagus's danger color instead of hera blue).
 */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    DialogShellComponent,
    MatButtonModule,
    MatDialogContent,
    MatDialogActions,
    TranslatePipe,
    BidiTranslateComponent,
  ],
  template: `
    <app-dialog-shell
      class="app-dialog"
      [title]="data.title | translate"
      closeLabel="dialog.close"
      (closeRequested)="close(false)"
      size="sm"
      [tone]="data.destructive ? 'danger' : 'default'"
    >
      <div mat-dialog-content>
        <p class="mb-0"><app-bidi-translate [key]="data.body" [params]="data.bodyParams" /></p>
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="gray app-pressable action-button action-button--secondary"
          type="button"
          (click)="close(false)"
        >
          {{ data.cancelLabel ?? 'dialog.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="tagus app-pressable action-button action-button--primary"
          [class.app-dialog__destructive]="data.destructive"
          type="button"
          (click)="close(true)"
        >
          {{ data.confirmLabel ?? 'dialog.confirm' | translate }}
        </button>
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
  styles: `
    .app-dialog [mat-dialog-content] {
      color: var(--paragraphColor);
    }

    /* Destructive confirms swap hera blue for the same Tagus pink the danger
       action button that opened the dialog uses, so the two reds never sit
       side by side. Specificity outranks the global .tagus.mat-unthemed
       token mapping. */
    .app-dialog .mat-mdc-unelevated-button.app-dialog__destructive {
      --mdc-filled-button-container-color: var(--appDangerFillColor);
      --mat-button-filled-container-color: var(--appDangerFillColor);
      --mat-button-filled-label-text-color: var(--appOnPrimaryColor);
      --mdc-filled-button-label-text-color: var(--appOnPrimaryColor);

      &:hover {
        --mdc-filled-button-container-color: var(--appDangerFillColor);
        --mat-button-filled-container-color: var(--appDangerFillColor);
        --mat-button-filled-label-text-color: var(--appOnPrimaryColor);
        --mdc-filled-button-label-text-color: var(--appOnPrimaryColor);
      }
    }
  `,
})
export class ConfirmDialogComponent {
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ConfirmDialogComponent, boolean>);

  close(result: boolean): void {
    this.dialogRef.close(result);
  }
}
