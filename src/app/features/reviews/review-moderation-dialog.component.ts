import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';

export type PlatformReviewAction = 'hide' | 'restore';

@Component({
  selector: 'app-review-moderation-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogShellComponent,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <app-dialog-shell
      [title]="'reviews.' + action + '.title' | translate"
      closeLabel="dialog.close"
      (closeRequested)="close()"
      size="sm"
      [tone]="action === 'hide' ? 'danger' : 'default'"
    >
      <div mat-dialog-content>
        <p>{{ 'reviews.' + action + '.prompt' | translate }}</p>
        <label class="d-block mb-8" for="review-moderation-reason">
          {{ 'reviews.history.reason' | translate }}
        </label>
        <textarea
          class="input-control"
          id="review-moderation-reason"
          rows="3"
          maxlength="1000"
          required
          [formControl]="reason"
        ></textarea>
      </div>
      <mat-dialog-actions align="end">
        <button mat-flat-button class="gray" type="button" (click)="close()">
          {{ 'dialog.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="tagus"
          type="button"
          [disabled]="reason.invalid"
          (click)="submit()"
        >
          {{ 'reviews.actions.' + action | translate }}
        </button>
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
})
export class ReviewModerationDialogComponent {
  private readonly dialog = inject(MatDialogRef<ReviewModerationDialogComponent, string>);
  readonly action = inject<PlatformReviewAction>(MAT_DIALOG_DATA);
  readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(1000)],
  });

  close(): void {
    this.dialog.close();
  }

  submit(): void {
    if (this.reason.valid) this.dialog.close(this.reason.value.trim());
  }
}
