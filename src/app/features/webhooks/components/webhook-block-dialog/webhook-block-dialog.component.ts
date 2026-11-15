import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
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

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantWebhook } from '@domain/models/webhook.model';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { WebhooksApiService } from '../../services/webhooks-api.service';

export interface WebhookBlockDialogData {
  webhookId: number;
  /** Shown in the dialog copy so the operator can see what they are stopping. */
  url: string;
  tenantName: string;
}

/**
 * Platform kill-switch — `POST /webhooks/{webhook}/block`.
 *
 * This is a **form** dialog rather than a confirm because `BlockWebhookRequest`
 * makes `reason` required (`required|string|max:500`); the reason is persisted
 * as `block_reason` and is the only record of why a tenant's integration
 * stopped. `tenant_id` is `prohibited` by the same request and is never sent —
 * and `X-Tenant-ID` never leaves this application at all.
 *
 * Blocking also sets `is_active = 0`. It is **not** the same state as an
 * automatic disablement (`disabled_at`), which the failure back-stop trips on
 * its own and which a later unblock will not clear — the copy says so.
 *
 * 422 maps onto the `reason` field; 404 (unknown webhook) and 403 are surfaced
 * inline with the server's own message and never sign the operator out.
 */
@Component({
  selector: 'app-webhook-block-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    DialogShellComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './webhook-block-dialog.component.html',
  styleUrl: './webhook-block-dialog.component.scss',
})
export class WebhookBlockDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(WebhooksApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef =
    inject<MatDialogRef<WebhookBlockDialogComponent, TenantWebhook | null>>(MatDialogRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly data = inject<WebhookBlockDialogData>(MAT_DIALOG_DATA);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /** `required|string|max:500` — mirrored so an over-long reason fails locally. */
  readonly form = this.fb.group({
    reason: this.fb.control('', {
      validators: [Validators.required, Validators.maxLength(500)],
    }),
  });

  controlError(name: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[name], { maxlength: 'validation.maxLength' });
  }

  close(): void {
    this.dialogRef.close(null);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    this.api
      .block(
        this.data.webhookId,
        { reason: this.form.getRawValue().reason.trim() },
        // The dialog renders its own failure; two notifications for one refusal
        // is noise. Hard rule 4 is unaffected — a 403 never signs anyone out.
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (webhook) => {
          this.submitState.finish();
          this.toast.success('webhooks.block.done');
          this.dialogRef.close(webhook ?? null);
        },
        error: (error: ApiError) => {
          const result = this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
          });
          // A 422 is already attached to `reason`; toasting it would duplicate.
          if (result.statusCode !== 422 && result.summary) {
            this.toast.error(result.summary);
          }
        },
      });
  }
}
