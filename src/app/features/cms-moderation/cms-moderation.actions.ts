import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Observable, finalize, switchMap } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';

export type CmsModerationResource = 'page' | 'menu' | 'block';

export interface CmsModerationTarget {
  id: number;
  label: string | null;
}

export interface CmsModerationOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

interface ModerationData {
  context: string;
  label: string;
  release: boolean;
}

@Component({
  selector: 'app-cms-moderation-dialog',
  imports: [DialogShellComponent, MatDialogModule, MatButtonModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog-shell
      [title]="(data.release ? 'cms.hold.release' : data.context + '.title') | translate"
      closeLabel="dialog.close"
      size="sm"
      [tone]="data.release ? 'default' : 'danger'"
      (closeRequested)="dialog.close()"
    >
      <div mat-dialog-content>
        <p>
          {{
            (data.release ? 'cms.hold.releasePrompt' : 'cms.hold.prompt')
              | translate: { name: data.label }
          }}
        </p>
        <div class="tagus-form-group">
          <label class="d-block mb-8" for="cms-moderation-reason">{{
            'cms.hold.reason' | translate
          }}</label>
          <textarea
            #note
            id="cms-moderation-reason"
            class="input-control"
            rows="4"
            maxlength="500"
            required
            dir="auto"
            (input)="reason.set(note.value.trim())"
          ></textarea>
        </div>
      </div>
      <mat-dialog-actions align="end">
        <button mat-flat-button type="button" class="gray" (click)="dialog.close()">
          {{ 'dialog.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          type="button"
          class="tagus"
          [disabled]="!reason()"
          (click)="dialog.close(reason())"
        >
          {{ (data.release ? 'cms.hold.release' : 'cms.hold.apply') | translate }}
        </button>
      </mat-dialog-actions>
    </app-dialog-shell>
  `,
})
export class CmsModerationDialogComponent {
  readonly data = inject<ModerationData>(MAT_DIALOG_DATA);
  readonly dialog = inject(MatDialogRef<CmsModerationDialogComponent, string>);
  readonly reason = signal('');
}

export function createCmsModerationAction(
  moderate: (id: number, reason: string) => Observable<unknown>,
  release?: (id: number, reason: string) => Observable<unknown>,
) {
  const dialog = inject(MatDialog);
  const destroyRef = inject(DestroyRef);
  const toast = inject(ToastService);
  const moderatingId = signal<number | null>(null);

  const confirm = (
    resource: CmsModerationResource,
    target: CmsModerationTarget,
    outcome: CmsModerationOutcome,
    releasing: boolean,
  ): void => {
    const action = releasing ? release : moderate;
    if (!action || moderatingId() !== null) return;

    const context = `cms.${resource}s.moderate`;
    const data: ModerationData = {
      context,
      label: target.label ?? `#${target.id}`,
      release: releasing,
    };
    moderatingId.set(target.id);
    dialog
      .open<CmsModerationDialogComponent, ModerationData, string>(CmsModerationDialogComponent, {
        data,
      })
      .afterClosed()
      .pipe(
        switchMap((reason) =>
          typeof reason === 'string' && reason.trim() ? action(target.id, reason.trim()) : EMPTY,
        ),
        takeUntilDestroyed(destroyRef),
        finalize(() => moderatingId.set(null)),
      )
      .subscribe({
        next: () => {
          toast.success(releasing ? 'cms.hold.released' : context + '.success');
          outcome.onSuccess();
        },
        error: (error: ApiError) => {
          if (!outcome.onError?.(error)) toast.error(error.message || 'errors.generic');
        },
      });
  };

  return {
    moderatingId: moderatingId.asReadonly(),
    confirmModerate: (
      resource: CmsModerationResource,
      target: CmsModerationTarget,
      outcome: CmsModerationOutcome,
    ) => confirm(resource, target, outcome, false),
    confirmRelease: (
      resource: CmsModerationResource,
      target: CmsModerationTarget,
      outcome: CmsModerationOutcome,
    ) => confirm(resource, target, outcome, true),
  };
}
