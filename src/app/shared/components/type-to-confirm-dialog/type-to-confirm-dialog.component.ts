import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

export interface TypeToConfirmDialogData {
  title: string;
  prompt: string;
  expectedValue: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

/**
 * Destructive-action guard in Tagus's `.create-dialog-box` chrome: the confirm
 * button stays disabled until the operator types the expected value verbatim.
 */
@Component({
  selector: 'app-type-to-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    DialogShellComponent,
    FormsModule,
    MatButtonModule,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
  ],
  template: `
    <app-dialog-shell
      class="app-dialog"
      [title]="data.title | translate"
      closeLabel="dialog.close"
      (closeRequested)="close(false)"
      size="sm"
      tone="danger"
      icon="ri-error-warning-line"
      [dirty]="typed().length > 0"
    >
      <div mat-dialog-content>
        <p>{{ data.prompt | translate }}</p>

        <div class="tagus-form-group without-icon">
          <label class="d-block mb-12 fw-semibold gray-color" [attr.for]="inputId">
            {{ data.expectedValue }}
          </label>
          <mat-form-field appearance="fill">
            <mat-label>{{ data.expectedValue }}</mat-label>
            <input
              matInput
              [id]="inputId"
              [ngModel]="typed()"
              (ngModelChange)="typed.set($event)"
              autocomplete="off"
            />
          </mat-form-field>
        </div>
      </div>

      <mat-dialog-actions align="end">
        <button mat-flat-button class="gray app-pressable" type="button" (click)="close(false)">
          {{ data.cancelLabel ?? 'dialog.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="tagus app-dialog__destructive app-pressable"
          type="button"
          [disabled]="typed() !== data.expectedValue"
          (click)="close(true)"
        >
          {{ data.confirmLabel ?? 'profile.actions.closeAccount' | translate }}
        </button>
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
  styles: `
    .app-dialog [mat-dialog-content] > p {
      color: var(--paragraphColor);
    }

    /* Destructive confirms swap hera blue for Tagus's danger color. Specificity
       outranks the global .tagus.mat-unthemed token mapping. */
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
export class TypeToConfirmDialogComponent {
  readonly data = inject<TypeToConfirmDialogData>(MAT_DIALOG_DATA);
  readonly typed = signal('');
  readonly inputId = `type-to-confirm-${nextDialogId++}`;

  private readonly dialogRef = inject(MatDialogRef<TypeToConfirmDialogComponent, boolean>);

  close(result: boolean): void {
    this.dialogRef.close(result);
  }
}

let nextDialogId = 0;
