import { formatMoney } from '@shared/utils/money-format';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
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
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import {
  PAYOUT_HOLD_REASON_MAX_LENGTH,
  PAYOUT_HOLD_REASON_MIN_LENGTH,
  Payout,
} from '@domain/models/payout.model';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PayoutsApiService } from '../../services/payouts-api.service';

export interface PayoutHoldDialogData {
  payout: Payout;
  /** Resolved owning-tenant name; the dialog falls back to `#id` without it. */
  tenantName: string | null;
  currencyName: string | null;
}

export type PayoutHoldDialogResult =
  | { kind: 'held'; payout: Payout | undefined }
  | { kind: 'not-found'; error: ApiError }
  | { kind: 'conflict'; error: ApiError };

/**
 * Hold a payout.
 *
 * This is a **form dialog, not a confirm dialog**: `HoldPayoutRequest` requires
 * a `reason` of 3–2000 characters, so there is a field to validate and a 422 to
 * map. Release, which takes no body, uses the shared `createConfirmAction`
 * instead.
 *
 * The identity block above the field is a safety requirement, not decoration:
 * `holdForAdmin()` resolves the payout with `findAny()` — **unscoped across
 * every tenant** — so the operator must see whose money is being paused before
 * confirming (settlements.md Constraint 1). Tenant, vendor, payout number and
 * amount are all shown.
 *
 * The mutation runs while the dialog is open so that:
 * - **422** maps onto the `reason` field in place, keeping the typed text;
 * - **409** closes with `conflict`, so the caller can refresh the row's
 *   status and display the server message;
 * - **404** (unknown payout, any tenant) closes with `not-found`. Neither is a
 *   session error and neither ever logs out.
 */
@Component({
  selector: 'app-payout-hold-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EntityLinkComponent,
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
  template: `
    <app-dialog-shell
      class="app-dialog payout-hold"
      [title]="'payouts.hold.title' | translate"
      closeLabel="actions.dismiss"
      (closeRequested)="close()"
      tone="warning"
      icon=""
      [busy]="busy()"
      [dirty]="form.dirty"
    >
      <form [formGroup]="form" (ngSubmit)="submit()">
        <div mat-dialog-content>
          <p class="gray-color mb-20">{{ 'payouts.hold.prompt' | translate }}</p>

          <!--
            Cross-tenant, unscoped target. Never collapse this block: it is the
            only thing standing between an operator and pausing the wrong
            tenant's money.
          -->
          <dl class="tagus-dl payout-hold__target" data-testid="payout-hold-target">
            <div>
              <dt class="fw-semibold">{{ 'payouts.columns.tenant' | translate }}</dt>
              <dd>
                <app-entity-link type="tenant" [id]="payout.tenant_id" [name]="tenantLabel()" />
              </dd>
            </div>
            <div>
              <dt class="fw-semibold">{{ 'payouts.columns.vendor' | translate }}</dt>
              <dd>
                <app-entity-link
                  type="vendor"
                  [id]="payout.vendor_id"
                  [name]="payout.vendor_name ?? null"
                />
              </dd>
            </div>
            <div>
              <dt class="fw-semibold">{{ 'payouts.columns.payoutNumber' | translate }}</dt>
              <dd>
                <bdi dir="ltr">{{ payoutNumber() }}</bdi>
              </dd>
            </div>
            <div>
              <dt class="fw-semibold">{{ 'payouts.columns.amount' | translate }}</dt>
              <!-- DECIMAL string + currency name, never a parsed number. -->
              <dd class="payout-hold__amount">
                <bdi dir="ltr">{{ amountLabel() }}</bdi>
              </dd>
            </div>
          </dl>

          @if (formError(); as summary) {
            <div class="app-dialog__error mb-20" role="alert" data-testid="payout-hold-error">
              {{ summary | translate }}
            </div>
          }

          <div class="tagus-form-group without-icon">
            <mat-form-field appearance="fill">
              <mat-label>{{ 'payouts.hold.reasonLabel' | translate }}</mat-label>

              <textarea
                matInput
                id="payout-hold-reason"
                rows="4"
                formControlName="reason"
                data-testid="payout-hold-reason"
                [attr.maxlength]="maxLength"
              ></textarea>
              @if (reasonError(); as error) {
                <mat-error>{{ error | translate }}</mat-error>
              }
            </mat-form-field>
            <p class="mb-0 mt-8 gray-color payout-hold__hint">
              <app-bidi-translate
                key="payouts.hold.reasonHint"
                [params]="{ min: minLength, max: maxLength }"
              />
            </p>
          </div>
        </div>

        <mat-dialog-actions align="end">
          <button
            mat-flat-button
            class="gray action-button action-button--secondary"
            type="button"
            [disabled]="busy()"
            (click)="close()"
          >
            {{ 'actions.cancel' | translate }}
          </button>
          <button
            mat-flat-button
            class="tagus app-dialog__destructive"
            type="submit"
            data-testid="payout-hold-submit"
            [disabled]="busy()"
          >
            {{ (busy() ? 'payouts.hold.holding' : 'payouts.actions.hold') | translate }}
          </button>
        </mat-dialog-actions>
      </form>
    </app-dialog-shell>
  `,
  styles: `
    @use '../../../../../styles/cartjoin-tokens' as cj;
    .payout-hold__target {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 14px;
      margin-bottom: 20px;
      padding: 14px 16px;
      border-radius: var(--cj-radius-sm);
      background: color-mix(in srgb, var(--dangerColor) 7%, transparent);
    }

    .payout-hold__target dd {
      margin-bottom: 0;
      color: var(--cj-ink);
      overflow-wrap: anywhere;
    }

    .payout-hold__amount {
      font-weight: 500;
    }

    .payout-hold__hint {
      font-size: var(--cj-text-xs);
    }

    .app-dialog .mat-mdc-unelevated-button.app-dialog__destructive {
      --mat-button-filled-container-color: var(--appDangerFillColor);
      --mat-button-filled-label-text-color: var(--appOnPrimaryColor);
    }

    @include cj.cj-down(md) {
      .payout-hold__target {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PayoutHoldDialogComponent {
  readonly data = inject<PayoutHoldDialogData>(MAT_DIALOG_DATA);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PayoutsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef =
    inject<MatDialogRef<PayoutHoldDialogComponent, PayoutHoldDialogResult | undefined>>(
      MatDialogRef,
    );
  private readonly submitState = createAsyncFormSubmit();

  readonly payout = this.data.payout;
  readonly minLength = PAYOUT_HOLD_REASON_MIN_LENGTH;
  readonly maxLength = PAYOUT_HOLD_REASON_MAX_LENGTH;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly form = this.fb.group({
    reason: [
      '',
      [
        Validators.required,
        Validators.minLength(PAYOUT_HOLD_REASON_MIN_LENGTH),
        Validators.maxLength(PAYOUT_HOLD_REASON_MAX_LENGTH),
      ],
    ],
  });

  readonly tenantLabel = computed(
    () => this.data.tenantName?.trim() || `#${this.payout.tenant_id}`,
  );
  readonly payoutNumber = computed(() => this.payout.payout_number?.trim() || `#${this.payout.id}`);
  readonly amountLabel = computed(() => {
    const currency = this.data.currencyName?.trim();
    return currency
      ? `${formatMoney(this.payout.amount)} ${currency}`
      : formatMoney(this.payout.amount);
  });

  reasonError(): string | null {
    return fieldError(this.form.controls.reason, {
      minlength: 'payouts.hold.validation.reasonTooShort',
      maxlength: 'payouts.hold.validation.reasonTooLong',
    });
  }

  close(): void {
    if (!this.busy()) {
      this.dialogRef.close();
    }
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    this.api
      .hold(
        this.payout.id,
        { reason: this.form.controls.reason.value.trim() },
        {
          ...formWriteOptions(),
          revision: this.payout.updated_at,
        },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (payout) => {
          this.submitState.finish();
          this.dialogRef.close({ kind: 'held', payout });
        },
        error: (error: ApiError) => {
          // 404 (unknown payout on any tenant) and 409 (illegal transition)
          // both mean "the list row is stale". Hand them back so the caller can
          // toast the server's own message and refresh the row's real status —
          // neither is a session error, so neither logs out.
          if (error.statusCode === 404) {
            this.submitState.finish();
            this.dialogRef.close({ kind: 'not-found', error });
            return;
          }
          if (error.statusCode === 409) {
            this.submitState.finish();
            this.dialogRef.close({ kind: 'conflict', error });
            return;
          }

          this.submitState.fail(error, {
            form: this.form,
            validationFallback: 'payouts.hold.validation.reasonInvalid',
            defaultMessage: 'errors.generic',
          });
        },
      });
  }
}
