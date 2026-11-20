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
import { VendorPayoutAccount } from '@domain/models/vendor-payout-account.model';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { VENDOR_PAYOUT_VERIFICATION_REFERENCE_MAX_LENGTH } from '../../models/vendor-payout-account-payload.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';

type VerificationAccount = VendorPayoutAccount & { destination_revision: number };

@Component({
  selector: 'app-vendor-payout-account-verification-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogShellComponent,
    EntityLinkComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <app-dialog-shell
      class="app-dialog"
      [title]="'vendorPayoutAccounts.verify.title' | translate"
      closeLabel="actions.dismiss"
      (closeRequested)="close()"
      [busy]="submitState.busy()"
      [dirty]="form.dirty"
    >
      <form [formGroup]="form" (ngSubmit)="submit()">
        <div mat-dialog-content>
          <p class="gray-color mb-20">{{ 'vendorPayoutAccounts.verify.prompt' | translate }}</p>

          <dl class="tagus-dl mb-20">
            <div>
              <dt>{{ 'vendorPayoutAccounts.fields.vendor' | translate }}</dt>
              <dd>
                <app-entity-link
                  type="vendor"
                  [id]="account.vendor_id"
                  [name]="account.vendor?.name ?? null"
                />
              </dd>
            </div>
            <div>
              <dt>{{ 'vendorPayoutAccounts.fields.tenant' | translate }}</dt>
              <dd>
                <app-entity-link
                  type="tenant"
                  [id]="account.tenant_id"
                  [name]="account.tenant?.name ?? null"
                />
              </dd>
            </div>
            <div>
              <dt>{{ 'vendorPayoutAccounts.fields.provider' | translate }}</dt>
              <dd>
                <bdi dir="auto">{{ account.provider }}</bdi>
              </dd>
            </div>
            <div>
              <dt>{{ 'vendorPayoutAccounts.fields.reference' | translate }}</dt>
              <dd class="text-break">
                <bdi dir="ltr">{{ account.external_account_reference }}</bdi>
              </dd>
            </div>
          </dl>

          @if (submitState.formError(); as summary) {
            <div class="app-dialog__error mb-20" role="alert">{{ summary | translate }}</div>
          }

          <div class="tagus-form-group without-icon">
            <label class="app-field-label" for="payout-verification-evidence">
              {{ 'vendorPayoutAccounts.verify.evidenceLabel' | translate }}
            </label>
            <mat-form-field appearance="fill" subscriptSizing="dynamic">
              <input
                id="payout-verification-evidence"
                matInput
                formControlName="evidence_reference"
                [maxLength]="evidenceMaxLength"
                autocomplete="off"
                dir="ltr"
              />
              @if (evidenceError(); as error) {
                <mat-error>{{ error | translate }}</mat-error>
              }
            </mat-form-field>
            <p class="app-field-hint">
              {{ 'vendorPayoutAccounts.verify.evidenceHint' | translate }}
            </p>
          </div>
        </div>

        <mat-dialog-actions align="end">
          <button
            mat-flat-button
            class="gray action-button action-button--secondary"
            type="button"
            [disabled]="submitState.busy()"
            (click)="close()"
          >
            {{ 'actions.cancel' | translate }}
          </button>
          <button
            mat-flat-button
            class="tagus action-button action-button--primary"
            type="submit"
            [disabled]="submitState.busy() || stale"
          >
            {{ 'vendorPayoutAccounts.actions.verify' | translate }}
          </button>
        </mat-dialog-actions>
      </form>
    </app-dialog-shell>
  `,
})
export class VendorPayoutAccountVerificationDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorPayoutAccountsApiService);
  private readonly dialogRef = inject(
    MatDialogRef<VendorPayoutAccountVerificationDialogComponent, boolean>,
  );
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly account = inject<VerificationAccount>(MAT_DIALOG_DATA);
  protected readonly submitState = createAsyncFormSubmit();
  protected readonly evidenceMaxLength = VENDOR_PAYOUT_VERIFICATION_REFERENCE_MAX_LENGTH;
  protected readonly form = this.fb.group({
    evidence_reference: [
      '',
      [Validators.required, Validators.pattern(/\S/), Validators.maxLength(this.evidenceMaxLength)],
    ],
  });
  protected stale = false;

  protected evidenceError(): string | null {
    return fieldError(this.form.controls.evidence_reference);
  }

  protected close(): void {
    if (!this.submitState.busy()) this.dialogRef.close(false);
  }

  protected submit(): void {
    if (this.stale || !this.submitState.begin(this.form)) {
      return;
    }

    this.api
      .verify(
        this.account.id,
        {
          destination_revision: this.account.destination_revision,
          evidence_reference: this.form.controls.evidence_reference.value.trim(),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.toast.success('vendorPayoutAccounts.verify.success');
          this.dialogRef.close(true);
        },
        error: (error: ApiError) => {
          this.stale = error.statusCode === 409;
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }
}
