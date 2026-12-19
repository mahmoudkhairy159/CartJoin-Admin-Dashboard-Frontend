import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';

interface ActionReasonDialogData {
  title: string;
  reasonLabel: string;
  description?: string;
  name?: string;
  destructive?: boolean;
}

@Component({
  selector: 'app-action-reason-dialog',
  imports: [DialogShellComponent, MatDialogModule, MatButtonModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog-shell
      [title]="data.title | translate"
      closeLabel="dialog.close"
      size="sm"
      [tone]="data.destructive ? 'danger' : 'default'"
      (closeRequested)="dialog.close()"
    >
      <div mat-dialog-content>
        @if (data.description) {
          <p>{{ data.description | translate: { name: data.name } }}</p>
        }
        <label class="d-block mb-8" for="action-reason">{{ data.reasonLabel | translate }}</label>
        <textarea
          #note
          id="action-reason"
          class="input-control"
          rows="3"
          maxlength="500"
          required
          dir="auto"
          (input)="reason.set(note.value.trim())"
        ></textarea>
      </div>
      <mat-dialog-actions align="end">
        <button mat-button type="button" (click)="dialog.close()">
          {{ 'dialog.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          type="button"
          [disabled]="!reason()"
          (click)="dialog.close(reason())"
        >
          {{ data.title | translate }}
        </button>
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
})
export class ActionReasonDialogComponent {
  readonly data = inject<ActionReasonDialogData>(MAT_DIALOG_DATA);
  readonly dialog = inject(MatDialogRef<ActionReasonDialogComponent, string>);
  readonly reason = signal('');
}
