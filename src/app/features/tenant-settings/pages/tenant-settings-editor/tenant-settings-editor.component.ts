import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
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
  FormRecord,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, catchError, finalize, of, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { refreshSettingsOnFocus } from '@core/api/settings-revision';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CurrencySelectComponent } from '@features/currencies/components/currency-select/currency-select.component';
import { GeoCascadeComponent } from '@features/geo/components/geo-cascade/geo-cascade.component';
import { TenantSelectComponent } from '@features/tenants/components/tenant-select/tenant-select.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { clearApiErrors, fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { TENANT_SETTINGS_PERMISSIONS } from '../../tenant-settings.permissions';
import {
  TenantSettingDetail,
  TenantSettingExport,
  TenantSettingImportPayload,
  TenantSettingSnapshotValues,
  TenantSettingUpdatePayload,
  TenantSettingValues,
} from '../../models/tenant-settings.model';
import {
  SnapshotEntry,
  SnapshotFileError,
  SnapshotValue,
  parseTenantSettingsSnapshot,
} from '../../models/tenant-settings-snapshot';
import { TenantSettingsApiService } from '../../services/tenant-settings-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { SettingsHistoryComponent } from '@shared/components/settings-history/settings-history.component';

type ImportMode = 'snapshot' | 'clone';

interface SnapshotReview {
  fileName: string;
  version?: number;
  fields: readonly SnapshotEntry[];
}

@Component({
  selector: 'app-tenant-settings-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    AlertComponent,
    SettingsHistoryComponent,
    EntityLinkComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    MatSlideToggleModule,
    HasPermissionDirective,
    CurrencySelectComponent,
    GeoCascadeComponent,
    TenantSelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './tenant-settings-editor.component.html',
  styleUrl: './tenant-settings-editor.component.scss',
})
export class TenantSettingsEditorComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TenantSettingsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly importState = createAsyncFormSubmit();
  private importTargetRevision = 0;
  private snapshotReadRevision = 0;
  readonly tenantLookup = inject(TenantLookup);

  readonly permissionsMap = TENANT_SETTINGS_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly tenantId = signal<number | null>(null);
  readonly settings = signal<TenantSettingDetail | null>(null);
  readonly settingsRevision = signal<string | null>(null);
  readonly revisionConflict = signal(false);
  readonly exportSnapshot = signal<TenantSettingExport | null>(null);
  readonly exporting = signal(false);
  readonly exportError = signal<string | null>(null);
  readonly saved = signal(false);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly importBusy = this.importState.busy;
  readonly importError = this.importState.formError;
  readonly snapshotReading = signal(false);
  readonly snapshotReview = signal<SnapshotReview | null>(null);
  readonly snapshotFileError = signal<SnapshotFileError | null>(null);
  readonly canManage = computed(() =>
    this.permissions.has(this.session.admin()?.role, TENANT_SETTINGS_PERMISSIONS.manage),
  );
  readonly canImport = computed(() =>
    this.permissions.has(this.session.admin()?.role, TENANT_SETTINGS_PERMISSIONS.import),
  );

  readonly form = this.fb.group({
    default_locale: this.fb.control<'en' | 'ar' | null>(null),
    currency_id: this.fb.control<number | null>(null),
    shipping_origin_country_id: this.fb.control<number | null>(null),
    shipping_origin_state_id: this.fb.control<number | null>(null),
    shipping_origin_city_id: this.fb.control<number | null>(null),
    allow_guest_checkout: this.fb.control(false),
    vendor_marketplace_enabled: this.fb.control(false),
    return_window_days: this.fb.control<number | null>(null, {
      validators: [Validators.min(0)],
    }),
    vendor_product_auto_publish: this.fb.control(false),
  });

  readonly importForm = this.fb.group({
    mode: this.fb.control<ImportMode>('clone'),
    source_tenant_id: this.fb.control<number | null>(null),
    settings: new FormRecord<FormControl<SnapshotValue>>({}),
  });

  constructor() {
    refreshSettingsOnFocus(
      () =>
        this.status() === 'ready' &&
        !this.hasUnsavedChanges() &&
        !this.busy() &&
        !this.importBusy() &&
        !this.revisionConflict(),
      () => this.reload(),
    );
    this.importForm.controls.mode.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.clearSnapshot());

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          this.tenantId.set(id);
          this.settingsRevision.set(null);
          this.revisionConflict.set(false);
          this.importTargetRevision += 1;
          this.resetImport();
          this.exportSnapshot.set(null);
          this.saved.set(false);
          if (id === null) {
            this.status.set('not-found');
            this.settings.set(null);
            return EMPTY;
          }
          return this.loadSettings(id);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  hasUnsavedChanges(): boolean {
    return (!this.saved() && this.form.dirty) || this.importForm.controls.settings.dirty;
  }

  /**
   * `tenantSettings.subtitle` reads "Tenant #{{tenantId}} configuration"; the
   * resolved name travels as the `tenantId` param so the subtitle shows the
   * tenant NAME, keeping the raw `#id` when the session-cached lookup misses.
   */
  tenantLabel(): string {
    const id = this.tenantId();
    if (id === null) {
      return '#';
    }
    return this.tenantLookup.nameFor(id) ?? `#${id}`;
  }

  reload(): void {
    const id = this.tenantId();
    if (id !== null) {
      this.loadSettings(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }

  fieldError(field: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[field]);
  }

  importFieldError(field: string): string | null {
    const control = this.importForm.get(field);
    return control
      ? fieldError(control, { pattern: 'tenantSettings.import.errors.wholeNumber' })
      : null;
  }

  save(): void {
    const id = this.tenantId();
    if (
      id === null ||
      !this.canManage() ||
      this.form.disabled ||
      this.importBusy() ||
      this.revisionConflict()
    ) {
      return;
    }

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    this.api
      .update(id, this.toUpdatePayload(), this.settingsRevision())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.saved.set(true);
          this.form.markAsPristine();
          this.toast.success('tenantSettings.form.saved');
          this.reload();
        },
        error: (error: ApiError) => {
          if (this.handleNotFound(error)) {
            this.submitState.finish();
            return;
          }
          if (error.statusCode === 409) {
            this.revisionConflict.set(true);
            this.submitState.finish();
            this.submitState.setFormError('settingsRevision.conflict');
            return;
          }
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
            validationSummary: 'tenantSettings.form.validationSummary',
          });
        },
      });
  }

  runExport(): void {
    const id = this.tenantId();
    if (id === null || this.exporting()) {
      return;
    }

    this.exportError.set(null);
    this.exporting.set(true);
    this.api
      .exportSnapshot(id)
      .pipe(
        finalize(() => this.exporting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (snapshot) => {
          this.exportSnapshot.set(snapshot ?? null);
          this.toast.success('tenantSettings.export.ready');
        },
        error: (error: ApiError) => {
          if (this.handleNotFound(error)) {
            return;
          }
          this.exportError.set(error.message || 'errors.generic');
        },
      });
  }

  copyExport(): void {
    const snapshot = this.exportSnapshot();
    if (!snapshot) {
      return;
    }

    void navigator.clipboard?.writeText(this.snapshotText(snapshot));
    this.toast.success('tenantSettings.export.copied');
  }

  downloadExport(): void {
    const snapshot = this.exportSnapshot();
    const id = this.tenantId();
    if (!snapshot || id === null) {
      return;
    }

    const blob = new Blob([this.snapshotText(snapshot)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tenant-${id}-settings.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  selectSnapshot(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.readSnapshot(file);
    }
  }

  async readSnapshot(file: File): Promise<void> {
    if (this.importBusy() || this.importForm.controls.mode.value !== 'snapshot') {
      return;
    }

    this.clearSnapshot();
    const revision = this.snapshotReadRevision;
    this.snapshotReading.set(true);
    let text: string;
    try {
      text = await file.text();
    } catch {
      if (revision === this.snapshotReadRevision) {
        this.snapshotReading.set(false);
        this.snapshotFileError.set({ message: 'tenantSettings.import.errors.readFailed' });
      }
      return;
    }

    if (revision !== this.snapshotReadRevision) {
      return;
    }
    this.snapshotReading.set(false);

    const parsed = parseTenantSettingsSnapshot(text);
    if ('error' in parsed) {
      this.snapshotFileError.set(parsed.error);
      return;
    }

    const controls = Object.fromEntries(
      parsed.fields.map((field) => [
        field.key,
        this.fb.control(field.value, snapshotValidators(field)),
      ]),
    );
    this.importForm.setControl('settings', new FormRecord(controls));
    this.snapshotReview.set({ ...parsed, fileName: file.name });
  }

  clearSnapshot(): void {
    this.snapshotReadRevision += 1;
    this.snapshotReading.set(false);
    this.snapshotReview.set(null);
    this.snapshotFileError.set(null);
    this.importState.setFormError(null);
    this.importForm.setControl('settings', new FormRecord<FormControl<SnapshotValue>>({}));
  }

  confirmImport(): void {
    const id = this.tenantId();
    if (
      id === null ||
      !this.canImport() ||
      this.busy() ||
      this.importBusy() ||
      this.snapshotReading()
    ) {
      return;
    }

    const payload = this.toImportPayload();
    if (payload === null || !this.importState.beginRequest()) {
      return;
    }

    const revision = this.importTargetRevision;
    const settingsRevision = this.settingsRevision();
    const data: ConfirmDialogData = {
      title: 'tenantSettings.import.confirm.title',
      body: 'tenantSettings.import.confirm.body',
      confirmLabel: 'tenantSettings.import.actions.import',
      destructive: true,
    };
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data,
        panelClass: 'app-dialog-panel',
      })
      .afterClosed()
      .pipe(
        switchMap((confirmed) =>
          confirmed === true &&
          revision === this.importTargetRevision &&
          settingsRevision === this.settingsRevision() &&
          !this.revisionConflict()
            ? this.api.importSnapshot(id, payload, settingsRevision)
            : EMPTY,
        ),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.importState.finish()),
      )
      .subscribe({
        next: () => {
          if (revision !== this.importTargetRevision) {
            return;
          }
          this.toast.success('tenantSettings.import.success');
          this.resetImport();
          this.reload();
        },
        error: (error: ApiError) => {
          if (revision === this.importTargetRevision) {
            if (error.statusCode === 409) {
              this.revisionConflict.set(true);
              this.importState.setFormError('settingsRevision.conflict');
              return;
            }
            this.importState.fail(error, {
              form: this.importForm,
              statusMessages: { 404: 'tenantSettings.import.errors.storeNotFound' },
            });
          }
        },
      });
  }

  backToDetail(): void {
    const id = this.tenantId();
    void this.router.navigate(id !== null ? ['/tenants', id] : ['/tenants']);
  }

  snapshotText(snapshot: TenantSettingExport): string {
    return JSON.stringify(snapshot, null, 2);
  }

  private loadSettings(id: number) {
    this.status.set('loading');
    return this.api
      .show(id, (revision) => {
        if (this.tenantId() === id) this.settingsRevision.set(revision);
      })
      .pipe(
        tap((settings) => {
          if (this.tenantId() !== id) return;
          if (!settings) {
            this.status.set('not-found');
            this.settings.set(null);
            return;
          }
          this.settings.set(settings);
          this.patchForm(settings);
          if (this.revisionConflict()) this.importState.setFormError(null);
          this.revisionConflict.set(false);
          this.submitState.setFormError(null);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (this.tenantId() !== id) return of(undefined);
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.settings.set(null);
            return of(undefined);
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
      );
  }

  private patchForm(settings: TenantSettingDetail): void {
    // Set access first so the mounted address controls can apply their parent
    // dependencies during reset, including on a refresh with no country.
    if (this.canManage()) {
      this.form.enable({ emitEvent: false });
    } else {
      this.form.disable({ emitEvent: false });
    }
    this.form.reset({
      default_locale: settings.default_locale ?? null,
      currency_id: settings.currency_id,
      shipping_origin_country_id: settings.shipping_origin_country_id,
      shipping_origin_state_id: settings.shipping_origin_state_id,
      shipping_origin_city_id: settings.shipping_origin_city_id,
      allow_guest_checkout: settings.allow_guest_checkout,
      vendor_marketplace_enabled: settings.vendor_marketplace_enabled,
      return_window_days: settings.return_window_days,
      vendor_product_auto_publish: settings.vendor_product_auto_publish,
    });
  }

  private toUpdatePayload(): TenantSettingUpdatePayload {
    const { default_locale, ...fields } = this.form.getRawValue() satisfies TenantSettingValues;
    return this.form.controls.default_locale.dirty ? { ...fields, default_locale } : fields;
  }

  private toImportPayload(): TenantSettingImportPayload | null {
    this.importState.setFormError(null);
    const { mode, source_tenant_id, settings } = this.importForm.controls;
    clearApiErrors(this.importForm);

    if (mode.value === 'clone') {
      const sourceTenantId = source_tenant_id.value;
      if (sourceTenantId === null) {
        source_tenant_id.setErrors({ required: true });
        source_tenant_id.markAsTouched();
        focusFirstInvalidControl(this.importForm, this.host.nativeElement);
        return null;
      }
      return { source_tenant_id: sourceTenantId };
    }

    const review = this.snapshotReview();
    if (review === null) {
      return null;
    }

    if (settings.invalid) {
      settings.markAllAsTouched();
      this.importState.setFormError('tenantSettings.import.validationSummary');
      const reviewElement = this.host.nativeElement.querySelector<HTMLElement>(
        '[formgroupname="settings"]',
      );
      if (reviewElement) {
        focusFirstInvalidControl(settings, reviewElement);
      }
      return null;
    }

    return {
      ...(review.version === undefined ? {} : { version: review.version }),
      settings: settings.getRawValue() as TenantSettingSnapshotValues,
    };
  }

  private resetImport(): void {
    this.clearSnapshot();
    this.importForm.reset({ mode: 'clone', source_tenant_id: null }, { emitEvent: false });
  }

  private handleNotFound(error: ApiError): boolean {
    if (error.statusCode !== 404) {
      return false;
    }
    this.status.set('not-found');
    this.settings.set(null);
    return true;
  }
}

function snapshotValidators(field: SnapshotEntry): ValidatorFn[] {
  if (field.type === 'boolean') {
    return [];
  }
  if (field.type === 'locale') {
    return [
      (control) =>
        control.value === null || control.value === 'en' || control.value === 'ar'
          ? null
          : { pattern: true },
    ];
  }
  const rules: ValidatorFn[] = [
    (control) =>
      control.value === null || Number.isSafeInteger(control.value) ? null : { pattern: true },
  ];
  if (field.type === 'currency') {
    return [...rules, Validators.min(1)];
  }
  rules.push(Validators.min(field.min));
  if (field.max !== undefined) {
    rules.push(Validators.max(field.max));
  }
  if (field.required) {
    rules.push(Validators.required);
  }
  return rules;
}
