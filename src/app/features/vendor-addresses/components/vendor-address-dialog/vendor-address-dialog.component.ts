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
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { VendorAddress } from '@domain/models/vendor-address.model';
import { GeoCascadeComponent } from '@features/geo/components/geo-cascade/geo-cascade.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { VendorAddressesApiService } from '../../services/vendor-addresses-api.service';
import {
  VENDOR_ADDRESS_LINE_MAX_LENGTH,
  VENDOR_ADDRESS_PHONE_MAX_LENGTH,
  VENDOR_ADDRESS_POSTAL_CODE_MAX_LENGTH,
  VendorAddressPayload,
} from '../../models/vendor-address-payload.model';

export interface VendorAddressDialogData {
  /** The vendor the tab is scoped to — fixed, never editable from here. */
  vendorId: number;
  vendorName: string | null;
  /** Absent on create; the record being edited otherwise. */
  address?: VendorAddress | null;
}

/**
 * Create/edit a vendor address in a modal, in Tagus's `.create-dialog-box`
 * chrome (the same shell `import-dialog` uses).
 *
 * A dialog rather than a route: an address is a small, wholly-owned child of
 * the vendor the operator is already looking at, and leaving the detail page to
 * edit one would lose the tab and the list's filter state.
 *
 * Closes with `true` once a write succeeds, so the list reloads.
 */
@Component({
  selector: 'app-vendor-address-dialog',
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
    MatSelectModule,
    GeoCascadeComponent,
  ],
  templateUrl: './vendor-address-dialog.component.html',
})
export class VendorAddressDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly addressesApi = inject(VendorAddressesApiService);
  private readonly dialogRef = inject(MatDialogRef<VendorAddressDialogComponent, boolean>);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly data = inject<VendorAddressDialogData>(MAT_DIALOG_DATA);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isEdit = computed(() => !!this.data.address);
  readonly titleKey = computed(() =>
    this.isEdit() ? 'vendorAddresses.dialog.editTitle' : 'vendorAddresses.dialog.createTitle',
  );

  readonly addressTypes = translatedComputed<
    readonly { value: VendorAddressType; label: string }[]
  >(() => [
    { value: VendorAddressType.LEGAL, label: this.i18n.instant('vendorAddresses.types.legal') },
    {
      value: VendorAddressType.WAREHOUSE,
      label: this.i18n.instant('vendorAddresses.types.warehouse'),
    },
    { value: VendorAddressType.OFFICE, label: this.i18n.instant('vendorAddresses.types.office') },
    {
      value: VendorAddressType.RETURNS,
      label: this.i18n.instant('vendorAddresses.types.returns'),
    },
  ]);

  /**
   * Every field except the owning vendor is `nullable` server-side, so nothing
   * here is `Validators.required` — only length caps, which mirror the rules.
   */
  readonly form = this.fb.group({
    type: this.fb.control<VendorAddressType | null>(null),
    line1: ['', [Validators.maxLength(VENDOR_ADDRESS_LINE_MAX_LENGTH)]],
    line2: ['', [Validators.maxLength(VENDOR_ADDRESS_LINE_MAX_LENGTH)]],
    postal_code: ['', [Validators.maxLength(VENDOR_ADDRESS_POSTAL_CODE_MAX_LENGTH)]],
    phone: ['', [Validators.maxLength(VENDOR_ADDRESS_PHONE_MAX_LENGTH)]],
    country_id: this.fb.control<number | null>(null),
    state_id: this.fb.control<number | null>(null),
    city_id: this.fb.control<number | null>(null),
  });

  constructor() {
    const address = this.data.address;
    if (address) {
      this.form.reset({
        type: address.type,
        line1: address.line1 ?? '',
        line2: address.line2 ?? '',
        postal_code: address.postal_code ?? '',
        phone: address.phone ?? '',
        country_id: address.country_id,
        state_id: address.state_id,
        city_id: address.city_id,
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

    const payload = this.toPayload();
    const id = this.data.address?.id;
    const request =
      id === undefined
        ? this.addressesApi.create(payload, formWriteOptions())
        : this.addressesApi.update(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.toast.success(
          id === undefined ? 'vendorAddresses.dialog.created' : 'vendorAddresses.dialog.updated',
        );
        this.dialogRef.close(true);
      },
      error: (error: ApiError) => {
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private toPayload(): VendorAddressPayload {
    const value = this.form.getRawValue();
    return {
      // Fixed by the tab; the operator never retargets an address from here.
      vendor_id: this.data.vendorId,
      type: value.type,
      line1: blankToNull(value.line1),
      line2: blankToNull(value.line2),
      postal_code: blankToNull(value.postal_code),
      phone: blankToNull(value.phone),
      // Always sent, `null` included — that is how a level gets cleared.
      country_id: value.country_id,
      state_id: value.state_id,
      city_id: value.city_id,
    };
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
