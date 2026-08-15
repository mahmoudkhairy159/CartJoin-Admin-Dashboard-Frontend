import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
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

@Component({
  selector: 'app-type-to-confirm-dialog',
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.title | translate }}</h2>
    <mat-dialog-content>
      <p>{{ data.prompt | translate }}</p>
      <mat-form-field appearance="outline">
        <mat-label>{{ data.expectedValue }}</mat-label>
        <input
          matInput
          [ngModel]="typed()"
          (ngModelChange)="typed.set($event)"
          autocomplete="off"
        />
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="close(false)">
        {{ data.cancelLabel ?? 'dialog.cancel' | translate }}
      </button>
      <button
        mat-flat-button
        color="warn"
        type="button"
        [disabled]="typed() !== data.expectedValue"
        (click)="close(true)"
      >
        {{ data.confirmLabel ?? 'profile.actions.closeAccount' | translate }}
      </button>
    </mat-dialog-actions>
  `,
})
export class TypeToConfirmDialogComponent {
  readonly data = inject<TypeToConfirmDialogData>(MAT_DIALOG_DATA);
  readonly typed = signal('');

  private readonly dialogRef = inject(MatDialogRef<TypeToConfirmDialogComponent, boolean>);

  close(result: boolean): void {
    this.dialogRef.close(result);
  }
}
