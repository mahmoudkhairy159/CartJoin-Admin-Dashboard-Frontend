import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import {
  WalletAccountLifecycleResult,
  WalletAccountStatusPayload,
} from '@domain/models/wallet.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { WALLET_UUID_PATTERN } from '../../wallet-display.util';
import { WalletApiService } from '../../services/wallet-api.service';

export type WalletAccountLifecycleAction = 'freeze' | 'unfreeze';

export interface AccountFreezeDialogData {
  action: WalletAccountLifecycleAction;
  /** Prefilled from the case row the operator opened this from; still editable. */
  tenantId?: number | null;
  /** Prefilled only when the operator already holds the account's UUID. */
  accountPublicId?: string | null;
}

/**
 * Compliance freeze / unfreeze — the only two writes on the platform wallet
 * surface, and the reason this is a **form** dialog rather than a confirm.
 *
 * `WalletAccountRepository::findByPublicId($tenantId, $publicId)` resolves the
 * account by its UUID `public_id` **within the body-supplied `tenant_id`**, so
 * the URL id alone does not identify an account: the pair is the key. A wrong
 * pair answers **404**, never 403 — deliberately indistinguishable from a
 * missing account (anti-enumeration), which is why the error copy says "no such
 * account for that tenant" rather than "wrong tenant".
 *
 * `tenant_id` in a request body is legitimate here (plan §5.1). The
 * `X-Tenant-ID` header is not, and is never sent.
 *
 * **The account UUID is typed, not picked.** There is no account list, search
 * or `list-dropdown` on this guard, and a case row carries only the internal
 * `wallet_account_id` — no endpoint translates that into a `public_id`. So the
 * operator supplies the UUID they already hold (from the ledger export, a
 * support ticket, or the tenant surface). It is pattern-validated client-side
 * because `whereUuid()` would otherwise turn a typo into a bare 404 with no
 * field to attach it to.
 *
 * Guards: freeze only from `ACTIVE`, unfreeze only from `FROZEN`; anything else
 * is a **409** `wallet-state-conflict`. 400 / 404 / 409 are surfaced in place,
 * with the server's message, and never sign the operator out.
 */
@Component({
  selector: 'app-account-freeze-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogShellComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    MatFormFieldModule,
    MatInputModule,
    EntitySelectComponent,
  ],
  templateUrl: './account-freeze-dialog.component.html',
  styleUrl: './account-freeze-dialog.component.scss',
})
export class AccountFreezeDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly walletApi = inject(WalletApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef =
    inject<MatDialogRef<AccountFreezeDialogComponent, WalletAccountLifecycleResult | null>>(
      MatDialogRef,
    );
  private readonly submitState = createAsyncFormSubmit();

  readonly data = inject<AccountFreezeDialogData>(MAT_DIALOG_DATA);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /** Status of the last failed attempt; drives the 409-specific hint. */
  readonly lastStatus = signal<number | null>(null);

  readonly isFreeze = computed(() => this.data.action === 'freeze');

  /**
   * Extra copy naming the state the transition requires. Shown only on a 409:
   * the server message says the account is in the wrong state, and this says
   * which state it would have to be in.
   */
  readonly conflictHint = computed(() =>
    this.isFreeze() ? 'wallet.lifecycle.conflict.freeze' : 'wallet.lifecycle.conflict.unfreeze',
  );
  readonly showConflictHint = computed(() => this.lastStatus() === 409);

  readonly titleKey = computed(() =>
    this.isFreeze() ? 'wallet.lifecycle.freeze.title' : 'wallet.lifecycle.unfreeze.title',
  );
  readonly descriptionKey = computed(() =>
    this.isFreeze()
      ? 'wallet.lifecycle.freeze.description'
      : 'wallet.lifecycle.unfreeze.description',
  );
  readonly submitKey = computed(() =>
    this.isFreeze() ? 'wallet.lifecycle.freeze.submit' : 'wallet.lifecycle.unfreeze.submit',
  );

  readonly tenantSource: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);

  readonly form = this.fb.group({
    // `whereUuid('account')`: a non-UUID never reaches the controller, so the
    // pattern check keeps the failure on the field instead of in a 404 toast.
    accountPublicId: this.fb.control('', {
      validators: [Validators.required, Validators.pattern(WALLET_UUID_PATTERN)],
    }),
    tenantId: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    // `required|string|max:64` — mirrored so an over-long code fails locally.
    reasonCode: this.fb.control('', {
      validators: [Validators.required, Validators.maxLength(64)],
    }),
    // `nullable|string|max:2000`.
    note: this.fb.control('', { validators: [Validators.maxLength(2000)] }),
  });

  constructor() {
    this.form.patchValue({
      accountPublicId: this.data.accountPublicId ?? '',
      tenantId: this.data.tenantId ?? null,
    });
  }

  controlError(name: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[name], {
      pattern: 'wallet.lifecycle.fields.accountInvalid',
      maxlength: 'validation.maxLength',
    });
  }

  close(): void {
    this.dialogRef.close(null);
  }

  submit(): void {
    this.lastStatus.set(null);
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const accountPublicId = this.form.getRawValue().accountPublicId.trim();
    // `formWriteOptions()` suppresses the interceptor's global 403 toast: this
    // dialog renders the failure inline, and two notifications for one refusal
    // is noise. Hard rule 4 is unaffected — a 403 never signs anyone out.
    const options = formWriteOptions();
    const request = this.isFreeze()
      ? this.walletApi.freeze(accountPublicId, this.payload(), options)
      : this.walletApi.unfreeze(accountPublicId, this.payload(), options);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (account) => {
        this.submitState.finish();
        this.toast.success(
          this.isFreeze() ? 'wallet.lifecycle.freeze.done' : 'wallet.lifecycle.unfreeze.done',
        );
        // The lifecycle projection, not a wallet-account row — the caller uses
        // it to refresh the affected row rather than to render a record.
        this.dialogRef.close(account ?? null);
      },
      error: (error: ApiError) => {
        const result = this.submitState.fail(error, {
          form: this.form,
          // 422 keys are the validation rule names, which are snake_case.
          validationAliases: { tenant_id: 'tenantId', reason_code: 'reasonCode' },
          // 400 / 404 / 409 all carry a translated server message; showing it
          // verbatim is more useful than a generic string, so no
          // `statusMessages` override — `fail()` already falls back to
          // `error.message`.
          defaultMessage: 'errors.generic',
        });
        this.lastStatus.set(result.statusCode);
        // 400 / 404 / 409 carry a server message worth surfacing loudly; a 422
        // is already attached to its fields, so toasting it would duplicate.
        if (result.statusCode !== 422 && result.summary) {
          this.toast.error(result.summary);
        }
      },
    });
  }

  private payload(): WalletAccountStatusPayload {
    const value = this.form.getRawValue();
    return {
      tenant_id: value.tenantId as number,
      reason_code: value.reasonCode.trim(),
      note: value.note,
    };
  }
}
