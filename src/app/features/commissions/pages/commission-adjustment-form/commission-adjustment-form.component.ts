import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { take } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionAdjustment } from '@domain/models/commission.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import {
  MoneyInputComponent,
  moneyStringValidator,
} from '@shared/components/money-input/money-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import {
  ADMIN_ADJUSTMENT_TYPES,
  adjustmentAmountSign,
  commissionAdjustmentTypeLabels,
} from '../../commission-display.util';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  CommissionAdjustmentFormValue,
  metadataJsonValidator,
  newIdempotencyKey,
  toCommissionAdjustmentPayload,
} from './commission-adjustment-payload';

const REASON_MAX_LENGTH = 2000;

/**
 * True when a failure cannot distinguish "the request never arrived" from "it
 * committed and the reply was lost":
 *
 * - `statusCode === 0` — what `ApiClient` reports for a network drop, an
 *   aborted request or a client-side timeout. The request may well have reached
 *   the server and committed.
 * - `502`/`503`/`504` — a proxy answering for an upstream it could not hear
 *   from. A gateway timeout in particular is the classic "it may have
 *   committed" case.
 *
 * **`500` is deliberately excluded.** The only documented 500 on this endpoint
 * is the `currency_id` foreign-key violation (Constraint 12), which aborts the
 * insert — nothing is written, so it stays an ordinary form error with its own
 * message rather than costing the operator a lookup. 4xx is likewise
 * unambiguous.
 */
function isOutcomeUnknown(error: ApiError): boolean {
  return error.statusCode === 0 || (error.statusCode >= 502 && error.statusCode <= 504);
}

/**
 * `POST /commission-adjustments` — the **only** write on this surface, and it is
 * append-only: there is no `PUT`, `DELETE` or void endpoint, so a mistaken
 * adjustment can only be neutralised by posting an equal-and-opposite one.
 *
 * The write is **not idempotent** (Constraint 11). Its only uniqueness guard is
 * `unique(refund_id, order_item_id)`, and a manual adjustment has
 * `refund_id = null`, which MySQL treats as always-distinct — so two clicks are
 * two ledger entries and two real money movements. Three defences, all required:
 *
 * 1. a `ConfirmDialog` summarising tenant, vendor, signed amount and type, and
 *    saying plainly that the entry is append-only and a duplicate submit creates
 *    a second real movement;
 * 2. the submit button disabled for the **whole** round trip (and while the
 *    dialog is open, so the dialog itself cannot be opened twice); and
 * 3. a success path that **navigates away**, leaving nothing resubmittable.
 *
 * The type select offers only 3 correction / 4 goodwill / 5 manual —
 * `StoreCommissionAdjustmentRequest` computes `array_diff(getValues(),
 * systemOnly())` and refund/return belong to the clawback pipeline (Constraint
 * 7). `reason` is marked required for all three, because the request's
 * after-validator demands it for every type that survives that diff — the
 * `nullable` in the rules array is misleading.
 */
@Component({
  selector: 'app-commission-adjustment-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    EntitySelectComponent,
    MoneyInputComponent,
  ],
  templateUrl: './commission-adjustment-form.component.html',
  styleUrl: './commission-adjustment-form.component.scss',
})
export class CommissionAdjustmentFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CommissionsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly busy = this.submitState.busy;
  /** True while the confirm dialog is open, so it cannot be opened twice. */
  readonly confirming = signal(false);
  readonly formError = this.submitState.formError;

  /**
   * Disabled for the entire interaction, dialog included (Constraint 11) — and
   * while the previous submit's outcome is unknown, because resubmitting then
   * is how an operator accidentally moves the money twice.
   */
  readonly submitDisabled = computed(
    () => this.busy() || this.confirming() || this.outcomeUnknown(),
  );

  readonly tenantSource = (query: { search?: string; per_page: number }) =>
    this.tenantsApi.listDropdown(query.search);
  readonly vendorSource = (query: { search?: string; per_page: number }) =>
    this.vendorsApi.listDropdown(query.search);
  readonly currencySource = (query: { search?: string; per_page: number }) =>
    this.currenciesApi.listDropdown(query.search);

  /** Captured from the pickers purely to name the records in the confirm dialog. */
  private readonly selectedTenant = signal<DropdownOption | null>(null);
  private readonly selectedVendor = signal<DropdownOption | null>(null);
  private readonly selectedCurrency = signal<DropdownOption | null>(null);

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null, Validators.required),
    vendor_id: this.fb.control<number | null>(null, Validators.required),
    // Constraint 12: `currency_id` has no `exists:` rule, and a bad id violates
    // the FK at insert → an unmapped 500. Sourced from the dropdown only.
    currency_id: this.fb.control<number | null>(null, Validators.required),
    type: this.fb.control<CommissionAdjustmentType | null>(null, Validators.required),
    amount: this.fb.control('', [
      Validators.required,
      // Mirrors `regex:/^-?\d+(\.\d{1,2})?$/` + `not_in:0,0.00,-0.00`.
      moneyStringValidator({ signed: true, nonZero: true }),
    ]),
    reason: this.fb.control('', [Validators.required, Validators.maxLength(REASON_MAX_LENGTH)]),
    order_id: this.fb.control<number | null>(null),
    order_item_id: this.fb.control<number | null>(null),
    order_item_commission_id: this.fb.control<number | null>(null),
    metadata: this.fb.control('', [metadataJsonValidator]),
  });

  readonly typeLabels = translatedComputed(() => commissionAdjustmentTypeLabels(this.i18n));
  readonly typeOptions = translatedComputed(() =>
    ADMIN_ADJUSTMENT_TYPES.map((value) => ({
      value,
      label: this.typeLabels()[value] ?? String(value),
    })),
  );

  readonly amountSign = signal<'debit' | 'credit' | 'zero'>('zero');

  constructor() {
    // The commission detail page hands over tenant/vendor/currency and the
    // commission being adjusted, so the operator does not retype a scope the
    // server will cross-check anyway (Constraint 13).
    const params = this.route.snapshot.queryParamMap;
    this.form.patchValue(
      {
        tenant_id: positiveIntegerQueryValue(params.get('tenantId')) ?? null,
        vendor_id: positiveIntegerQueryValue(params.get('vendorId')) ?? null,
        currency_id: positiveIntegerQueryValue(params.get('currencyId')) ?? null,
        order_id: positiveIntegerQueryValue(params.get('orderId')) ?? null,
        order_item_id: positiveIntegerQueryValue(params.get('orderItemId')) ?? null,
        order_item_commission_id:
          positiveIntegerQueryValue(params.get('orderItemCommissionId')) ?? null,
      },
      { emitEvent: false },
    );
    this.form.markAsPristine();

    this.form.controls.amount.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.amountSign.set(adjustmentAmountSign(value)));
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.busy();
  }

  onTenantSelected(option: DropdownOption | null): void {
    this.selectedTenant.set(option);
  }

  onVendorSelected(option: DropdownOption | null): void {
    this.selectedVendor.set(option);
  }

  onCurrencySelected(option: DropdownOption | null): void {
    this.selectedCurrency.set(option);
  }

  controlError(
    path:
      'amount' | 'reason' | 'metadata' | 'order_id' | 'order_item_id' | 'order_item_commission_id',
  ): string | null {
    const control = this.form.get(path);
    if (!control) {
      return null;
    }

    return fieldError(control, {
      maxlength:
        path === 'reason' ? 'commissions.adjustments.form.validation.reasonLength' : undefined,
      // Constraint 7: the request's after-validator attaches
      // `commission::app.adjustments.not-found` → "Commission adjustment not
      // found." to the `reason` key. That message is simply wrong and would
      // confuse an operator, so every server-authored `reason` error is replaced
      // with our own copy. Client-side `maxLength` already catches the only
      // other rule on the field, so nothing informative is lost.
      api: path === 'reason' ? 'commissions.adjustments.form.validation.reasonRequired' : undefined,
    });
  }

  metadataError(): string | null {
    const control = this.form.controls.metadata;
    if ((control.touched || control.dirty) && control.hasError('metadataJson')) {
      return 'commissions.adjustments.form.validation.metadata';
    }
    return this.controlError('metadata');
  }

  submit(): void {
    this.submitState.setFormError(null);

    if (this.submitDisabled()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    this.confirm();
  }

  cancel(): void {
    void this.router.navigate(['/commission-adjustments']);
  }

  /**
   * Mandatory pre-submit confirmation. The body names the tenant, the vendor,
   * the **signed** amount and the type, and states that the entry is append-only
   * and that a duplicate submit creates a second real money movement.
   */
  private confirm(): void {
    const value = this.form.getRawValue() as CommissionAdjustmentFormValue;
    const type = value.type;

    this.confirming.set(true);

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'commissions.adjustments.confirm.title',
          body: 'commissions.adjustments.confirm.body',
          bodyParams: {
            tenant: this.selectedTenant()?.name ?? `#${value.tenant_id}`,
            vendor: this.selectedVendor()?.name ?? `#${value.vendor_id}`,
            currency: this.selectedCurrency()?.name ?? `#${value.currency_id}`,
            amount: value.amount.trim(),
            type: type === null ? '' : (this.typeLabels()[type] ?? String(type)),
          },
          confirmLabel: 'commissions.adjustments.confirm.action',
          cancelLabel: 'dialog.cancel',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        this.confirming.set(false);
        if (confirmed === true) {
          this.send(value);
        }
      });
  }

  /**
   * Whether the last submit's outcome is unknown — the request failed in a way
   * that cannot distinguish "never arrived" from "committed, reply lost".
   * Submitting again is blocked while this is set.
   */
  readonly outcomeUnknown = signal(false);
  /** `undefined` until checked; then the row that landed, or `null` for "not found". */
  readonly recoveredRow = signal<CommissionAdjustment | null | undefined>(undefined);
  readonly checkingOutcome = signal(false);
  readonly outcomeCheckFailed = signal(false);

  /**
   * Stable for the lifetime of one logical submission, so a retry of the *same*
   * adjustment carries the *same* key and stays identifiable. Rotated only once
   * a submission is known to have landed.
   */
  private idempotencyKey = newIdempotencyKey();

  /**
   * Looks the submission up by its key. Three outcomes, all distinct in the UI:
   * found (it landed — navigate to it, never resubmit), not found on the first
   * page (probably did not land — resubmitting is now the operator's informed
   * choice), or the check itself failed (still unknown).
   */
  checkOutcome(): void {
    if (this.checkingOutcome()) {
      return;
    }

    const value = this.form.getRawValue() as CommissionAdjustmentFormValue;
    this.checkingOutcome.set(true);
    this.outcomeCheckFailed.set(false);

    this.api
      .findAdjustmentByIdempotencyKey(this.idempotencyKey, {
        tenantId: value.tenant_id ?? undefined,
        vendorId: value.vendor_id ?? undefined,
        type: value.type ?? undefined,
        amount: value.amount.trim(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (row) => {
          this.checkingOutcome.set(false);
          this.recoveredRow.set(row ?? null);
          if (row) {
            // It landed. Leave for the ledger exactly as a success would, so the
            // form cannot be resubmitted into a duplicate.
            this.form.markAsPristine();
            this.outcomeUnknown.set(false);
            void this.router.navigate(['/commission-adjustments'], {
              queryParams: { highlight: row.id },
            });
          }
        },
        error: () => {
          this.checkingOutcome.set(false);
          this.outcomeCheckFailed.set(true);
        },
      });
  }

  /**
   * Explicit "it did not land, submit it again" after a check came back empty.
   * Deliberately not automatic and not reachable while the outcome is unknown.
   */
  retryAfterCheck(): void {
    if (this.recoveredRow() !== null) {
      return;
    }

    this.recoveredRow.set(undefined);
    this.outcomeUnknown.set(false);
    this.submit();
  }

  private send(value: CommissionAdjustmentFormValue): void {
    // `beginRequest` flips `busy` without re-validating; the form was validated
    // before the dialog opened and has been untouched since.
    if (!this.submitState.beginRequest()) {
      return;
    }

    this.api
      .createAdjustment(
        toCommissionAdjustmentPayload(value, this.idempotencyKey),
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.submitState.finish();
          this.form.markAsPristine();
          // This submission is settled; any later one is a different logical
          // write and must not reuse its key.
          this.idempotencyKey = newIdempotencyKey();
          this.toast.success('commissions.adjustments.form.created');
          // Navigating away is part of the anti-duplicate contract: the form
          // must not be left resubmittable. `created` is read rather than
          // echoed — when `order_item_commission_id` was supplied the action
          // overwrites `order_id`/`order_item_id` with the commission's own
          // (Constraint 13), so the ledger row is the truth, not the form.
          void this.router.navigate(['/commission-adjustments'], {
            queryParams: created?.id ? { highlight: created.id } : {},
          });
        },
        error: (error: ApiError) => {
          // An ambiguous failure: the request may have committed before the
          // connection died. Since 2026-09-10 the server honours
          // `metadata.idempotency_key` (a replay returns the original row with
          // 200), so a retry with the SAME key is safe; the lookup state below
          // still tells the operator which of the two happened.
          if (isOutcomeUnknown(error)) {
            this.submitState.finish();
            this.outcomeUnknown.set(true);
            return;
          }

          // Field 422s map onto their controls; the **domain** 422 arrives as
          // `errors: { commission: [msg] }` — a literal key, not a form field —
          // so `mapLaravelErrorsToForm` leaves it unmapped and
          // `createAsyncFormSubmit` promotes it to the form-level summary. A
          // naive `setErrors` loop would drop it silently.
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
            statusMessages: {
              // Constraint 12: a non-existent `currency_id` passes validation
              // and every domain check, then violates the FK → unmapped 500.
              500: 'commissions.adjustments.form.error.server',
            },
          });
        },
      });
  }
}
