import { TenantVendorsApiService } from '@features/tenant-vendors/services/tenant-vendors-api.service';
import { TENANT_VENDOR_PERMISSIONS } from '@features/tenant-vendors/tenant-vendors.permissions';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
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
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, combineLatest, map, of, take } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { CommissionAdjustment } from '@domain/models/commission.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { OrdersApiService } from '@features/orders/services/orders-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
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
  adjustmentAmountSign,
  commissionAdjustmentTypeLabels,
} from '../../commission-display.util';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  CommissionAdjustmentFormValue,
  adjustmentConfirmBodyParams,
  adjustmentControlErrorOverrides,
  adjustmentTypeOptions,
  isOutcomeUnknown,
  metadataPairsValidator,
  newIdempotencyKey,
  REASON_MAX_LENGTH,
  toCommissionAdjustmentPayload,
} from './commission-adjustment-payload';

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
  private readonly tenantVendorsApi = inject(TenantVendorsApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly ordersApi = inject(OrdersApiService);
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
    this.tenantsApi.listDropdown(query.search, query.per_page).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((option) => ({
                ...option,
                name:
                  'code' in option && typeof option.code === 'string' && option.code
                    ? `${option.name} (${option.code})`
                    : option.name,
              })),
            }
          : page,
      ),
    );
  readonly vendorSource: EntitySelectSource = (query) => {
    const tenantId = this.tenantId();
    if (
      tenantId !== null &&
      this.permissions.has(this.session.admin()?.role, TENANT_VENDOR_PERMISSIONS.show)
    ) {
      return this.tenantVendorsApi
        .list({
          tenantId,
          status: TenantVendorStatus.APPROVED,
          search: query.search,
          per_page: query.per_page,
          page: query.page,
        })
        .pipe(
          map((page) =>
            page
              ? {
                  ...page,
                  items: page.items.map((row) => ({
                    id: row.vendor_id,
                    name: row.vendor?.name || `#${row.vendor_id}`,
                    image: row.vendor?.logo_url ?? null,
                  })),
                }
              : page,
          ),
        );
    }
    return this.vendorsApi.listDropdown(query.search, query.per_page);
  };
  readonly currencySource = (query: { search?: string; per_page: number }) =>
    combineLatest([
      this.currenciesApi.listDropdown(query.search, query.per_page),
      this.currencyLookup.codes().pipe(catchError(() => of(new Map<number, string>()))),
    ]).pipe(
      map(([page, codes]) =>
        page
          ? {
              ...page,
              items: page.items.map((option) => ({
                ...option,
                name: codes.get(option.id)
                  ? `${codes.get(option.id)} - ${option.name}`
                  : option.name,
              })),
            }
          : page,
      ),
    );

  /**
   * The link scope, mirrored into signals so the sources and reload tokens can
   * read it without subscribing to the form from a template expression.
   */
  private readonly tenantId = signal<number | null>(null);
  private readonly vendorId = signal<number | null>(null);
  private readonly currencyId = signal<number | null>(null);
  private readonly orderId = signal<number | null>(null);
  private readonly commissionId = signal<number | null>(null);

  /**
   * The commission picker is only meaningful once the triplet the server
   * cross-checks against exists. Until then the field shows a hint instead of
   * an option list that could only ever offer out-of-scope rows.
   */
  readonly commissionScopeReady = computed(
    () => this.tenantId() !== null && this.vendorId() !== null && this.currencyId() !== null,
  );

  /** True while the order links are frozen because a commission supplies them. */
  readonly orderLinksLockedByCommission = computed(() => this.commissionId() !== null);

  /** The order-item picker is meaningless — and its endpoint 422s — without an order. */
  readonly orderItemReady = computed(() => this.orderId() !== null);

  /**
   * Only in-scope commissions are offered, because
   * `CreateCommissionAdjustmentAction::validate()` rejects a commission whose
   * tenant, vendor or currency differs from the adjustment's — and reports it
   * under the literal key `commission`, which matches no control and so can
   * only ever appear in the form-level summary. Preventing the combination
   * beats explaining it afterwards.
   *
   * `order_id`, when set, narrows further: it is a real constraint on which
   * commissions are relevant, and a smaller feed is also what lets
   * `app-entity-select` resolve a seeded id to its label instead of `#412`.
   */
  readonly commissionSource: EntitySelectSource = (query) => {
    if (!this.commissionScopeReady()) {
      return of(undefined);
    }

    return this.api.commissionDropdown({
      search: query.search,
      per_page: query.per_page,
      tenantId: this.tenantId() ?? undefined,
      vendorId: this.vendorId() ?? undefined,
      currencyId: this.currencyId() ?? undefined,
      orderId: this.orderId() ?? undefined,
    });
  };

  readonly orderSource: EntitySelectSource = (query) => {
    const tenantId = this.tenantId();
    const vendorId = this.vendorId();
    const currencyId = this.currencyId();
    if (tenantId === null || vendorId === null || currencyId === null) {
      return of(undefined);
    }

    return this.ordersApi.orderDropdown({
      search: query.search,
      per_page: query.per_page,
      tenantId,
      vendorId,
      currencyId,
    });
  };

  /**
   * `order-items/list-dropdown` requires `orderId`. Answering `of(undefined)`
   * rather than calling without one keeps that 422 unreachable instead of
   * surfacing it as an empty picker with a mystery error line.
   */
  readonly orderItemSource: EntitySelectSource = (query) => {
    const orderId = this.orderId();
    if (orderId === null) {
      return of(undefined);
    }

    return this.ordersApi.orderItemDropdown({
      orderId,
      search: query.search,
      per_page: query.per_page,
    });
  };

  /**
   * `app-entity-select` refetches when this changes. The commission feed
   * depends on four ids, so the token has to name all four — a scalar would
   * leave the previous tenant's commissions on screen, which look plausible and
   * are exactly the ones the server will reject.
   */
  readonly commissionReloadToken = computed(
    () => `${this.tenantId()}|${this.vendorId()}|${this.currencyId()}|${this.orderId()}`,
  );
  readonly vendorReloadToken = computed(() => this.tenantId());
  readonly orderReloadToken = computed(() =>
    [this.tenantId(), this.vendorId(), this.currencyId()].join(':'),
  );
  readonly orderItemReloadToken = computed(() => this.orderId());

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
    // Metadata edited as key/value pairs; the array-level validator keeps
    // blank-key and duplicate-key rows from ever reaching the payload.
    metadata_pairs: this.fb.array([this.metadataPairGroup()], {
      validators: metadataPairsValidator,
    }),
  });

  private metadataPairGroup(): FormGroup<{ key: FormControl<string>; value: FormControl<string> }> {
    return this.fb.group({ key: this.fb.control(''), value: this.fb.control('') });
  }

  readonly typeLabels = translatedComputed(() => commissionAdjustmentTypeLabels(this.i18n));
  readonly typeOptions = translatedComputed(() => adjustmentTypeOptions(this.typeLabels()));

  readonly amountSign = signal<'debit' | 'credit' | 'zero'>('zero');

  constructor() {
    // Order matters. The dependency subscriptions go in **first**, then the
    // query-param seed is applied with `emitEvent: false` — so the seed cannot
    // trip the very cascade that would wipe it, and a later operator edit still
    // cascades normally.
    this.wireDependentControls();
    this.seedFromQueryParams();

    this.form.controls.amount.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.amountSign.set(adjustmentAmountSign(value)));
  }

  /**
   * The link fields form a dependency chain, and every edge of it exists to
   * keep an invalid combination from ever being submitted:
   *
   * - **tenant** changes ⇒ vendor, order, order item and commission are all
   *   from the previous tenant and are cleared. Not cosmetic: a vendor from
   *   another tenant is a domain 422 under `commission`.
   * - **vendor** or **currency** changes ⇒ every dependent reference is cleared, because
   *   a linked commission must match both.
   * - **order** changes ⇒ the order item is cleared, and its *control* is
   *   enabled or disabled — disabled on the control, not merely in the view,
   *   so a stale id cannot ride along in `getRawValue()`.
   * - **a commission is picked** ⇒ both order controls are cleared and
   *   disabled. The server overwrites `order_id`/`order_item_id` with the
   *   commission's own anyway, so leaving them editable only invites a
   *   contradiction the operator will never see resolved. Clearing them also
   *   removes them from the payload, which makes the action's
   *   `for('order', …)` / `for('order_item', …)` mismatch errors unreachable.
   */
  private wireDependentControls(): void {
    const controls = this.form.controls;

    controls.tenant_id.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.tenantId.set(value);
      this.clearControl(controls.vendor_id);
      this.clearControl(controls.order_id);
      this.clearControl(controls.order_item_id);
      this.clearControl(controls.order_item_commission_id);
      this.syncScopeSignals();
      this.syncLinkControls();
    });

    controls.vendor_id.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.vendorId.set(value);
      this.clearControl(controls.order_id);
      this.clearControl(controls.order_item_id);
      this.clearControl(controls.order_item_commission_id);
      this.syncScopeSignals();
      this.syncLinkControls();
    });

    controls.currency_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.currencyId.set(value);
        this.clearControl(controls.order_id);
        this.clearControl(controls.order_item_id);
        this.clearControl(controls.order_item_commission_id);
        this.syncScopeSignals();
        this.syncLinkControls();
      });

    controls.order_id.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.orderId.set(value);
      this.clearControl(controls.order_item_id);
      this.syncLinkControls();
    });

    controls.order_item_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncScopeSignals());

    controls.order_item_commission_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.commissionId.set(value);
        this.syncLinkControls();
      });
  }

  /**
   * The commission detail page hands over tenant/vendor/currency, the order and
   * the commission being adjusted, so the operator does not retype a scope the
   * server will cross-check anyway (Constraint 13).
   *
   * Patched **one control at a time, outermost first** and with
   * `emitEvent: false`, because each id only resolves to a label once its
   * parents are in place: an unscoped commission feed cannot find commission
   * #412 in the pages `app-entity-select` is willing to fetch, and the picker
   * would render `#412` instead of the row's name.
   */
  private seedFromQueryParams(): void {
    const params = this.route.snapshot.queryParamMap;
    const controls = this.form.controls;
    const seed = { emitEvent: false } as const;

    controls.tenant_id.setValue(positiveIntegerQueryValue(params.get('tenantId')) ?? null, seed);
    controls.vendor_id.setValue(positiveIntegerQueryValue(params.get('vendorId')) ?? null, seed);
    controls.currency_id.setValue(
      positiveIntegerQueryValue(params.get('currencyId')) ?? null,
      seed,
    );
    controls.order_id.setValue(positiveIntegerQueryValue(params.get('orderId')) ?? null, seed);
    controls.order_item_id.setValue(
      positiveIntegerQueryValue(params.get('orderItemId')) ?? null,
      seed,
    );
    controls.order_item_commission_id.setValue(
      positiveIntegerQueryValue(params.get('orderItemCommissionId')) ?? null,
      seed,
    );

    this.syncScopeSignals();
    this.syncLinkControls();
    this.form.markAsPristine();
  }

  /** Mirrors the current control values into the signals the sources read. */
  private syncScopeSignals(): void {
    const value = this.form.getRawValue();
    this.tenantId.set(value.tenant_id);
    this.vendorId.set(value.vendor_id);
    this.currencyId.set(value.currency_id);
    this.orderId.set(value.order_id);
    this.commissionId.set(value.order_item_commission_id);
  }

  /**
   * `reset(null)` **before** `disable()`, in that order and never the reverse.
   * `getRawValue()` includes disabled controls, and
   * `toCommissionAdjustmentPayload` omits an optional FK only when it is
   * `null` — so disabling a control that still held an id would send it
   * anyway, which is the exact bug this lock exists to prevent.
   */
  private syncLinkControls(): void {
    const controls = this.form.controls;
    const lockedByCommission = controls.order_item_commission_id.value !== null;

    this.setLinkEnabled(controls.order_id, !lockedByCommission);
    this.setLinkEnabled(
      controls.order_item_id,
      !lockedByCommission && controls.order_id.value !== null,
    );
  }

  private setLinkEnabled(control: FormControl<number | null>, enabled: boolean): void {
    if (enabled === control.enabled) {
      return;
    }

    if (enabled) {
      control.enable({ emitEvent: false });
      return;
    }

    control.reset(null, { emitEvent: false });
    control.disable({ emitEvent: false });
  }

  /**
   * Clearing a dependent never re-enters the cascade: the child's own
   * subscription is what would fire, and everything it would do is already
   * being done by the caller in the same pass.
   */
  private clearControl(control: FormControl<number | null>): void {
    if (control.value === null) {
      return;
    }

    control.setValue(null, { emitEvent: false });
  }

  hasUnsavedChanges(): boolean {
    return (this.form.dirty || this.metadataPairs.dirty) && !this.busy();
  }

  /** Key-value rows for the metadata object, edited as pairs instead of raw JSON. */
  readonly metadataPairs = this.form.controls.metadata_pairs;

  addMetadataPair(): void {
    this.metadataPairs.push(this.fb.group({ key: '', value: '' }));
    this.metadataPairs.markAsDirty();
  }

  removeMetadataPair(index: number): void {
    this.metadataPairs.removeAt(index);
    this.metadataPairs.markAsDirty();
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

  controlError(path: 'amount' | 'reason'): string | null {
    const control = this.form.get(path);
    if (!control) {
      return null;
    }

    return fieldError(control, adjustmentControlErrorOverrides(path));
  }

  metadataError(): string | null {
    const array = this.form.controls.metadata_pairs;
    if (!array.touched && !array.dirty) {
      return null;
    }

    if (array.hasError('metadataKeyRequired')) {
      return 'commissions.adjustments.form.validation.metadataKeyRequired';
    }
    if (array.hasError('metadataDuplicate')) {
      return 'commissions.adjustments.form.validation.metadataDuplicate';
    }
    return null;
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

    this.confirming.set(true);

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'commissions.adjustments.confirm.title',
          body: 'commissions.adjustments.confirm.body',
          bodyParams: adjustmentConfirmBodyParams(
            value,
            {
              tenant: this.selectedTenant(),
              vendor: this.selectedVendor(),
              currency: this.selectedCurrency(),
            },
            this.typeLabels(),
          ),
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
