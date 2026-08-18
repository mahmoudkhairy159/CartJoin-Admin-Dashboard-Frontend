import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription } from 'rxjs';

import { ExportJobService, ExportJobState } from '@core/api/export-job.service';
import { ApiError } from '@core/models/api-error.model';
import {
  ExportJobStatusResponse,
  ImportDispatch,
  ImportPreviewDispatch,
} from '@domain/models/export-job.model';
import {
  ADMIN_IMPORT_EXTENSIONS,
  AdminImportFileValidationError,
  validateAdminImportFile,
} from '@shared/validators/admin-auth.validators';

/**
 * Structurally identical to the feature's `ImportAdminsPayload`; kept local so the
 * shared dialog does not depend on a feature module. The host supplies the API
 * (backed by `AdminsApiService`) through `MAT_DIALOG_DATA`.
 */
export interface ImportDialogPayload {
  file: File;
  chunk_size?: number;
  override?: 0 | 1;
}

export interface ImportDialogApi {
  startImport(payload: ImportDialogPayload): Observable<ImportDispatch | undefined>;
  startImportValidation(
    payload: ImportDialogPayload,
  ): Observable<ImportPreviewDispatch | undefined>;
  importValidationStatus(jobId: string): Observable<ExportJobStatusResponse | undefined>;
}

export interface ImportDialogData {
  api: ImportDialogApi;
}

const IMPORT_CHUNK_SIZE_DEFAULT = 500;

@Component({
  selector: 'app-import-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'export.import.title' | translate }}</h2>

    <mat-dialog-content>
      <div class="app-form import-dialog__form">
        <div class="tagus-form-group">
          <span>{{ 'export.import.file.label' | translate }}</span>

          <div
            class="import-dialog__drop"
            [class.is-invalid]="fileError()"
            (dragover)="onDragOver($event)"
            (dragleave)="onDragLeave($event)"
            (drop)="onDrop($event)"
          >
            <input
              type="file"
              class="import-dialog__input"
              data-testid="import-file-input"
              [accept]="accept"
              (change)="onFileChange($event)"
            />
            <i class="ri-upload-cloud-2-line" aria-hidden="true"></i>
            <p class="import-dialog__prompt">{{ 'export.import.file.prompt' | translate }}</p>
            <p class="import-dialog__hint">{{ 'export.import.file.hint' | translate }}</p>
          </div>

          @if (file(); as chosen) {
            <p class="import-dialog__chosen">
              <span class="import-dialog__chosen-name">{{ chosen.name }}</span>
              <span class="import-dialog__chosen-size">{{ readableSize(chosen.size) }}</span>
              <button
                type="button"
                class="import-dialog__remove"
                data-testid="import-file-remove"
                (click)="removeFile()"
              >
                {{ 'export.import.file.remove' | translate }}
              </button>
            </p>
          }

          @if (fileError(); as failure) {
            <p class="app-field-error" role="alert" data-testid="import-file-error">
              {{ failure | translate }}
            </p>
          }
        </div>

        <div class="import-dialog__options">
          <mat-form-field appearance="outline" class="import-dialog__chunk">
            <mat-label>{{ 'export.import.fields.chunkSize' | translate }}</mat-label>
            <input
              matInput
              type="number"
              min="10"
              max="1000"
              [value]="chunkSize()"
              (input)="onChunkSizeInput($event)"
            />
          </mat-form-field>

          <label class="import-dialog__override">
            <input
              type="checkbox"
              [checked]="override()"
              (change)="onOverrideChange($event)"
            />
            <span>{{ 'export.import.fields.override' | translate }}</span>
          </label>
        </div>

        @if (chunkSizeError(); as failure) {
          <p class="app-field-error" role="alert" data-testid="import-chunk-error">
            {{ failure | translate }}
          </p>
        }

        @if (validationState(); as state) {
          <div class="import-dialog__status" data-testid="import-validation-status">
            @switch (state.phase) {
              @case ('starting') {
                <span class="import-dialog__spinner" aria-hidden="true"></span>
                <span>{{ 'export.import.phase.starting' | translate }}</span>
              }
              @case ('polling') {
                <span class="import-dialog__spinner" aria-hidden="true"></span>
                <span>
                  {{ 'export.import.phase.polling' | translate }} —
                  {{ statusLabel(state) | translate }}
                </span>
              }
              @case ('ready') {
                <span>
                  <i class="ri-checkbox-circle-line" aria-hidden="true"></i>
                  {{ 'export.import.phase.ready' | translate }}
                </span>
              }
              @case ('failed') {
                <span class="import-dialog__failure">{{ failureMessage(state) | translate }}</span>
              }
              @case ('expired') {
                <span class="import-dialog__failure">{{ failureMessage(state) | translate }}</span>
              }
              @case ('timeout') {
                <span class="import-dialog__failure">
                  {{ 'export.import.phase.timeout' | translate }}
                </span>
                <button
                  mat-stroked-button
                  type="button"
                  data-testid="import-validation-recheck"
                  (click)="recheckValidation()"
                >
                  {{ 'export.actions.recheck' | translate }}
                </button>
              }
            }
          </div>
        }

        @if (previewRows(); as rows) {
          @if (rows.length > 0) {
            <div class="import-dialog__preview" data-testid="import-preview">
              <h3>{{ 'export.import.preview.title' | translate }}</h3>
              <dl class="import-dialog__preview-list">
                @for (row of rows; track row.key) {
                  <div class="import-dialog__preview-row">
                    <dt>{{ row.label }}</dt>
                    <dd>{{ row.value }}</dd>
                  </div>
                }
              </dl>
            </div>
          } @else {
            <p class="app-muted">{{ 'export.import.preview.empty' | translate }}</p>
          }
        }

        @if (importDispatch(); as dispatch) {
          <p class="import-dialog__dispatched" data-testid="import-dispatched">
            <i class="ri-information-line" aria-hidden="true"></i>
            {{ 'export.import.dispatched.message' | translate }}
          </p>
        }

        @if (importError(); as failure) {
          <p class="app-field-error" role="alert">{{ failure | translate }}</p>
        }
      </div>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="close()">
        {{ 'export.import.actions.close' | translate }}
      </button>
      <button
        mat-stroked-button
        type="button"
        data-testid="import-validate"
        [disabled]="!canSubmit() || validationBusy()"
        (click)="validateFile()"
      >
        <i class="ri-file-search-line" aria-hidden="true"></i>
        {{ 'export.import.actions.validate' | translate }}
      </button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        data-testid="import-submit"
        [disabled]="!canSubmit() || importing()"
        (click)="importFile()"
      >
        <i class="ri-upload-2-line" aria-hidden="true"></i>
        {{ 'export.import.actions.import' | translate }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .import-dialog__form {
      min-width: 0;
    }

    .import-dialog__drop {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 4px;
      padding: 20px 25px;
      text-align: center;
      border: 1px dashed var(--app-color-border);
      border-radius: 10px;
      transition:
        border-color 0.15s ease,
        background 0.15s ease;
    }

    .import-dialog__drop i {
      color: var(--app-color-primary);
      font-size: 1.75rem;
      line-height: 1;
    }

    .import-dialog__input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }

    .import-dialog__drop:has(.import-dialog__input:focus-visible) {
      border-color: var(--app-color-primary);
      background: color-mix(in srgb, var(--app-color-primary) 6%, transparent);
    }

    .import-dialog__drop.is-invalid {
      border-color: var(--app-color-danger);
    }

    .import-dialog__prompt {
      margin: 0;
      color: var(--app-color-text);
      font-size: 0.875rem;
      font-weight: 600;
    }

    .import-dialog__hint {
      margin: 0;
      color: var(--app-color-muted);
      font-size: 0.8125rem;
    }

    .import-dialog__chosen {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
      font-size: 0.8125rem;
    }

    .import-dialog__chosen-name {
      overflow: hidden;
      color: var(--app-color-text);
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .import-dialog__chosen-size {
      color: var(--app-color-muted);
    }

    .import-dialog__remove {
      margin-inline-start: auto;
      padding: 0;
      color: var(--app-color-danger);
      background: none;
      border: none;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    .import-dialog__options {
      display: flex;
      align-items: center;
      gap: var(--app-space-4);
      flex-wrap: wrap;
    }

    .import-dialog__chunk {
      flex: 0 1 180px;
    }

    .import-dialog__override {
      display: inline-flex;
      align-items: center;
      gap: var(--app-space-2);
      min-height: 40px;
      color: var(--app-color-text);
      font-size: 0.875rem;
      cursor: pointer;
    }

    .import-dialog__status {
      display: flex;
      align-items: center;
      gap: var(--app-space-2);
      flex-wrap: wrap;
      padding: var(--app-space-3) var(--app-space-4);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
      color: var(--app-color-muted);
      font-size: 0.875rem;
    }

    .import-dialog__status i {
      color: var(--app-color-primary);
    }

    .import-dialog__failure {
      color: var(--app-color-danger);
    }

    .import-dialog__spinner {
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      border: 2px solid var(--app-color-border);
      border-top-color: var(--app-color-primary);
      border-radius: 50%;
      animation: import-dialog-spin 0.8s linear infinite;
    }

    .import-dialog__preview {
      display: grid;
      gap: var(--app-space-2);
      padding: var(--app-space-4);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
    }

    .import-dialog__preview h3 {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 700;
    }

    .import-dialog__preview-list {
      display: grid;
      gap: var(--app-space-1);
      margin: 0;
    }

    .import-dialog__preview-row {
      display: flex;
      justify-content: space-between;
      gap: var(--app-space-4);
    }

    .import-dialog__preview-row dt {
      color: var(--app-color-muted);
    }

    .import-dialog__preview-row dd {
      margin: 0;
      font-weight: 600;
    }

    .import-dialog__dispatched {
      display: flex;
      align-items: center;
      gap: var(--app-space-2);
      margin: 0;
      padding: var(--app-space-3) var(--app-space-4);
      border: 1px solid color-mix(in srgb, var(--app-color-primary) 45%, transparent);
      border-radius: var(--app-radius-md);
      color: var(--app-color-primary);
      background: color-mix(in srgb, var(--app-color-primary) 9%, transparent);
      font-size: 0.875rem;
    }

    @keyframes import-dialog-spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class ImportDialogComponent {
  private readonly exportJobService = inject(ExportJobService);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<ImportDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ImportDialogComponent>);
  private validationSubscription: Subscription | undefined;

  readonly accept = ADMIN_IMPORT_EXTENSIONS.map((extension) => `.${extension}`).join(',');

  readonly file = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);
  readonly chunkSize = signal(String(IMPORT_CHUNK_SIZE_DEFAULT));
  readonly override = signal(true);
  readonly validationState = signal<ExportJobState | null>(null);
  readonly importDispatch = signal<ImportDispatch | null>(null);
  readonly importError = signal<string | null>(null);
  readonly importing = signal(false);

  readonly chunkSizeError = computed(() => {
    const raw = this.chunkSize().trim();
    const value = Number(raw);
    if (!raw || !Number.isInteger(value) || value < 10 || value > 1000) {
      return 'export.import.errors.chunkSize';
    }
    return null;
  });

  readonly canSubmit = computed(() => !!this.file() && !this.fileError() && !this.chunkSizeError());

  readonly validationBusy = computed(() => {
    const phase = this.validationState()?.phase;
    return phase === 'starting' || phase === 'polling';
  });

  /**
   * The preview payload is the job's `stats_snapshot`, whose keys are not pinned by
   * any backend Resource (plan.md OPEN-3). Every key that arrives is rendered as a
   * labelled row — never assumed, never dropped.
   */
  readonly previewRows = computed(() => {
    const preview = this.validationState()?.response?.preview;
    if (!preview) {
      return [];
    }

    return Object.entries(preview).map(([key, value]) => ({
      key,
      label: prettifyKey(key),
      value: formatPreviewValue(value),
    }));
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.validationSubscription?.unsubscribe());
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectFile(input.files?.[0] ?? null);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.selectFile(event.dataTransfer?.files?.[0] ?? null);
  }

  removeFile(): void {
    this.selectFile(null);
  }

  onChunkSizeInput(event: Event): void {
    this.chunkSize.set((event.target as HTMLInputElement).value);
  }

  onOverrideChange(event: Event): void {
    this.override.set((event.target as HTMLInputElement).checked);
  }

  /** Dry-run validation: start the preview job and poll `import/validate/{job}/status`. */
  validateFile(): void {
    const payload = this.payload();
    if (!payload) {
      return;
    }

    this.importDispatch.set(null);
    this.importError.set(null);
    this.runValidation(
      this.exportJobService.startAndPoll(
        () => this.data.api.startImportValidation(payload),
        (jobId) => this.data.api.importValidationStatus(jobId),
        { destroyRef: this.destroyRef },
      ),
    );
  }

  recheckValidation(): void {
    const jobId = this.validationState()?.jobId;
    if (!jobId) {
      this.validateFile();
      return;
    }

    this.runValidation(
      this.exportJobService.pollStatus(jobId, (id) => this.data.api.importValidationStatus(id), {
        destroyRef: this.destroyRef,
      }),
    );
  }

  /**
   * The real import is fire-and-forget: `POST /admins/import` returns a job id, but there
   * is **no import status route** — the route list exposes `import/validate/{job}/status`
   * only. Polling would spin against a 404 forever, so dispatch is confirmed here and the
   * operator is told the import continues in the background.
   */
  importFile(): void {
    const payload = this.payload();
    if (!payload || this.importing()) {
      return;
    }

    this.importing.set(true);
    this.importError.set(null);
    this.data.api
      .startImport(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          this.importing.set(false);
          if (dispatch) {
            this.importDispatch.set(dispatch);
          } else {
            this.importError.set('errors.generic');
          }
        },
        error: (error: ApiError) => {
          this.importing.set(false);
          this.importError.set(error.message || 'errors.generic');
        },
      });
  }

  statusLabel(state: ExportJobState): string {
    return `export.status.${state.status ?? 'QUEUED'}`;
  }

  /** The server's own localized message; only a 429 is replaced with a cooldown hint. */
  failureMessage(state: ExportJobState): string {
    if (state.error?.statusCode === 429) {
      return 'export.cooldown.message';
    }
    return state.message ?? 'errors.generic';
  }

  readableSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  close(): void {
    this.dialogRef.close();
  }

  private selectFile(file: File | null): void {
    this.file.set(file);
    // A new file invalidates any previous job result.
    this.validationState.set(null);
    this.importDispatch.set(null);
    this.importError.set(null);
    this.validationSubscription?.unsubscribe();

    if (!file) {
      this.fileError.set(null);
      return;
    }

    // Client-side checks run before any network call: a wrong extension or an
    // oversized file is rejected here, matching what the backend would 422 on.
    const failure = validateAdminImportFile(file);
    this.fileError.set(failure ? fileErrorKey(failure) : null);
  }

  private payload(): ImportDialogPayload | null {
    const file = this.file();
    if (!file || this.fileError() || this.chunkSizeError()) {
      return null;
    }

    return {
      file,
      chunk_size: Number(this.chunkSize().trim()),
      override: this.override() ? 1 : 0,
    };
  }

  private runValidation(states: Observable<ExportJobState>): void {
    this.validationSubscription?.unsubscribe();
    this.validationSubscription = states
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => this.validationState.set(state));
  }
}

function fileErrorKey(failure: AdminImportFileValidationError): string {
  return failure === 'tooLarge'
    ? 'export.import.errors.tooLarge'
    : 'export.import.errors.invalidExtension';
}

/** Purely cosmetic: underscores/hyphens to spaces. Never interprets the key's meaning. */
function prettifyKey(key: string): string {
  return key.replace(/[_-]+/g, ' ').trim() || key;
}

/** Defensive rendering: objects and arrays are stringified, primitives stringified directly. */
function formatPreviewValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}
