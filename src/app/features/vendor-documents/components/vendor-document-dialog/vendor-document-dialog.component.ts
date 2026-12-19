import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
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
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';
import { VendorDocument } from '@domain/models/vendor-document.model';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { VendorDocumentsApiService } from '../../services/vendor-documents-api.service';
import { VENDOR_DOCUMENT_PERMISSIONS } from '../../vendor-documents.permissions';
import {
  VENDOR_DOCUMENT_FILE_MAX_BYTES,
  VendorDocumentCreatePayload,
  VendorDocumentUpdatePayload,
  validateVendorDocumentFile,
} from '../../models/vendor-document-payload.model';

export interface VendorDocumentDialogData {
  vendorId: number;
  vendorName: string | null;
  document?: VendorDocument | null;
}

/**
 * Upload or amend a vendor verification document.
 *
 * The file is the point of the record, so the two modes differ: on create it is
 * `required|file`, on edit it is `sometimes` — leaving the picker empty keeps
 * whatever is already stored rather than clearing it.
 *
 * `status` is editable here because `StoreVendorDocumentRequest` accepts it, but
 * it is gated on `vendor-documents.approve`: an operator who can upload but not
 * review should not be able to self-approve through the create form. Approve and
 * reject remain the row actions.
 */
@Component({
  selector: 'app-vendor-document-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    DateFieldComponent,
    DialogShellComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    MatFormFieldModule,
    MatSelectModule,
    HasPermissionDirective,
  ],
  templateUrl: './vendor-document-dialog.component.html',
})
export class VendorDocumentDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly documentsApi = inject(VendorDocumentsApiService);
  private readonly dialogRef = inject(MatDialogRef<VendorDocumentDialogComponent, boolean>);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly data = inject<VendorDocumentDialogData>(MAT_DIALOG_DATA);
  readonly approvePermission = VENDOR_DOCUMENT_PERMISSIONS.approve;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly file = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);
  readonly dragging = signal(false);
  readonly maxFileBytes = VENDOR_DOCUMENT_FILE_MAX_BYTES;
  readonly isEdit = computed(() => !!this.data.document);
  readonly titleKey = computed(() =>
    this.isEdit() ? 'vendorDocuments.dialog.editTitle' : 'vendorDocuments.dialog.createTitle',
  );
  /** On edit the stored file stands in for a fresh pick, so none is required. */
  readonly fileRequired = computed(() => !this.isEdit());

  readonly documentTypes = translatedComputed<
    readonly { value: VendorDocumentType; label: string }[]
  >(() => [
    {
      value: VendorDocumentType.TRADE_LICENSE,
      label: this.i18n.instant('vendorDocuments.types.tradeLicense'),
    },
    {
      value: VendorDocumentType.TAX_CERTIFICATE,
      label: this.i18n.instant('vendorDocuments.types.taxCertificate'),
    },
    {
      value: VendorDocumentType.BANK_STATEMENT,
      label: this.i18n.instant('vendorDocuments.types.bankStatement'),
    },
    {
      value: VendorDocumentType.IDENTITY_DOCUMENT,
      label: this.i18n.instant('vendorDocuments.types.identityDocument'),
    },
    { value: VendorDocumentType.OTHER, label: this.i18n.instant('vendorDocuments.types.other') },
  ]);

  readonly statuses = translatedComputed<
    readonly { value: VendorDocumentStatus | 'unchanged'; label: string }[]
  >(() =>
    [
      {
        value: 'unchanged' as const,
        label: this.i18n.instant('vendorDocuments.expiry.keepStatus'),
      },
      {
        value: VendorDocumentStatus.PENDING,
        label: this.i18n.instant('vendorDocuments.status.pending'),
      },
      {
        value: VendorDocumentStatus.APPROVED,
        label: this.i18n.instant('vendorDocuments.status.approved'),
      },
      {
        value: VendorDocumentStatus.REJECTED,
        label: this.i18n.instant('vendorDocuments.status.rejected'),
      },
    ].filter(
      (option) =>
        option.value !== VendorDocumentStatus.REJECTED ||
        this.permissions.has(this.session.admin()?.role, VENDOR_DOCUMENT_PERMISSIONS.reject),
    ),
  );

  readonly form = this.fb.group({
    expires_on: this.fb.control(''),
    type: this.fb.control<VendorDocumentType | null>(null, { validators: [Validators.required] }),
    status: this.fb.control<VendorDocumentStatus | 'unchanged'>('unchanged'),
  });

  constructor() {
    const document = this.data.document;
    if (document) {
      this.form.reset({
        type: document.type,
        status: 'unchanged',
        expires_on: document.expires_on ?? '',
      });
    }
  }

  controlError(name: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[name]);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectFile(input.files?.[0] ?? null);
    // Allow re-picking the same file after clear.
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.selectFile(event.dataTransfer?.files?.[0] ?? null);
  }

  clearFile(): void {
    this.file.set(null);
    this.fileError.set(null);
  }

  readableSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  openFile(document: VendorDocument): void {
    this.documentsApi
      .openFile(document.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => this.toast.error(this.i18n.instant('vendorDocuments.list.previewUnavailable')),
      });
  }

  close(): void {
    this.dialogRef.close(false);
  }

  private selectFile(selected: File | null): void {
    if (!selected) {
      this.clearFile();
      return;
    }

    const failure = validateVendorDocumentFile(selected);
    this.fileError.set(failure);
    this.file.set(failure ? null : selected);
  }

  submit(): void {
    this.submitState.setFormError(null);

    const file = this.file();
    if (this.fileError()) {
      this.submitState.setFormError(this.fileError());
      return;
    }
    if (this.fileRequired() && !file) {
      this.fileError.set('vendorDocuments.file.required');
      this.submitState.setFormError('vendorDocuments.file.required');
      return;
    }

    if (!this.submitState.begin(this.form)) {
      return;
    }

    const document = this.data.document;
    const request = document
      ? this.documentsApi.update(document.id, this.toUpdatePayload(file), formWriteOptions())
      : this.documentsApi.create(this.toCreatePayload(file as File), formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.toast.success(
          document ? 'vendorDocuments.dialog.updated' : 'vendorDocuments.dialog.created',
        );
        this.dialogRef.close(true);
      },
      error: (error: ApiError) => {
        this.submitState.fail(error, {
          form: this.form,
          // The file field is called `path` server-side and has no control here.
          validationAliases: { path: 'type' },
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  private toCreatePayload(file: File): VendorDocumentCreatePayload {
    const value = this.form.getRawValue();
    const payload: VendorDocumentCreatePayload = {
      vendor_id: this.data.vendorId,
      type: value.type as VendorDocumentType,
      path: file,
      expires_on: value.expires_on || null,
    };
    // Omitted rather than sent as null, so the column default (`pending`) wins.
    if (typeof value.status === 'number') {
      payload.status = value.status;
    }
    return payload;
  }

  private toUpdatePayload(file: File | null): VendorDocumentUpdatePayload {
    const value = this.form.getRawValue();
    const payload: VendorDocumentUpdatePayload = {
      vendor_id: this.data.vendorId,
      type: value.type as VendorDocumentType,
    };
    if (typeof value.status === 'number') {
      payload.status = value.status;
    }
    const expiry = value.expires_on || null;
    if (expiry !== (this.data.document?.expires_on ?? null)) payload.expires_on = expiry;
    // Absent unless the operator picked a replacement — every update rule is
    // `sometimes`, so omitting `path` leaves the stored file untouched.
    if (file) {
      payload.path = file;
    }
    return payload;
  }
}
