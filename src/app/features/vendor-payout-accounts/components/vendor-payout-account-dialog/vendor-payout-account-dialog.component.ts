import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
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
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorPayoutAccount } from '@domain/models/vendor-payout-account.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';
import { VENDOR_PAYOUT_ACCOUNT_PERMISSIONS } from '../../vendor-payout-accounts.permissions';
import {
  VENDOR_PAYOUT_PROVIDER_MAX_LENGTH,
  VENDOR_PAYOUT_REFERENCE_MAX_LENGTH,
  VendorPayoutAccountCreatePayload,
  VendorPayoutAccountUpdatePayload,
} from '../../models/vendor-payout-account-payload.model';

export interface VendorPayoutAccountDialogData {
  vendorId: number;
  vendorName: string | null;
  account?: VendorPayoutAccount | null;
}

/**
 * Create/edit a vendor payout account.
 *
 * Unlike a vendor address, `tenant_id` is **required** here: a payout
 * destination is per-(vendor, tenant) and that pair is uniquely constrained, so
 * the dialog asks for the tenant explicitly.
 *
 * `external_account_reference` is encrypted at rest and masked on list rows, so
 * the field is only ever pre-filled from a single-record `show` — the caller
 * must pass a fully loaded `account`, never a list row.
 */
@Component({
  selector: 'app-vendor-payout-account-dialog',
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
    MatSlideToggleModule,
    EntitySelectComponent,
    HasPermissionDirective,
  ],
  templateUrl: './vendor-payout-account-dialog.component.html',
})
export class VendorPayoutAccountDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly accountsApi = inject(VendorPayoutAccountsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly dialogRef = inject(MatDialogRef<VendorPayoutAccountDialogComponent, boolean>);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly data = inject<VendorPayoutAccountDialogData>(MAT_DIALOG_DATA);
  readonly verifyPermission = VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.verify;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isEdit = computed(() => !!this.data.account);
  readonly titleKey = computed(() =>
    this.isEdit()
      ? 'vendorPayoutAccounts.dialog.editTitle'
      : 'vendorPayoutAccounts.dialog.createTitle',
  );
  readonly tenantSource: EntitySelectSource = (query) =>
    this.tenantsApi.listApprovedForVendorDropdown(this.data.vendorId, query.search);

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    provider: ['', [Validators.required, Validators.maxLength(VENDOR_PAYOUT_PROVIDER_MAX_LENGTH)]],
    external_account_reference: [
      '',
      [Validators.required, Validators.maxLength(VENDOR_PAYOUT_REFERENCE_MAX_LENGTH)],
    ],
    is_verified: this.fb.control<0 | 1>(0),
  });

  constructor() {
    const account = this.data.account;
    if (account) {
      this.form.reset({
        tenant_id: account.tenant_id,
        provider: account.provider,
        external_account_reference: account.external_account_reference,
        is_verified: account.is_verified ? 1 : 0,
      });
    } else {
      this.tenantsApi
        .listApprovedForVendorDropdown(this.data.vendorId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (page) => {
            if (
              page?.pagination.total === 1 &&
              page.items.length === 1 &&
              this.form.controls.tenant_id.pristine &&
              this.form.controls.tenant_id.value === null
            ) {
              this.form.controls.tenant_id.setValue(page.items[0]!.id);
            }
          },
          error: () => {
            /* The picker remains available for an explicit selection. */
          },
        });
    }
  }

  controlError(name: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[name]);
  }

  close(): void {
    this.dialogRef.close(false);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const account = this.data.account;
    const request = account
      ? this.accountsApi.update(account.id, this.toPayload(), formWriteOptions())
      : this.accountsApi.create(this.toPayload(), formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.toast.success(
          account ? 'vendorPayoutAccounts.dialog.updated' : 'vendorPayoutAccounts.dialog.created',
        );
        this.dialogRef.close(true);
      },
      error: (error: ApiError) => {
        // A duplicate (vendor_id, tenant_id) arrives two ways: as a validation
        // error on `vendor_id` from the form request's composite unique rule,
        // or as a bare 422 with only a message from
        // `DuplicatePayoutAccountException`. The first maps to the tenant field
        // — the only half of the pair the operator can change here; the second
        // falls through to the summary.
        this.submitState.fail(error, {
          form: this.form,
          validationAliases: { vendor_id: 'tenant_id' },
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  private toPayload(): VendorPayoutAccountCreatePayload & VendorPayoutAccountUpdatePayload {
    const value = this.form.getRawValue();
    return {
      vendor_id: this.data.vendorId,
      tenant_id: value.tenant_id as number,
      provider: value.provider.trim(),
      external_account_reference: value.external_account_reference.trim(),
      is_verified: value.is_verified,
    };
  }
}
