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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ShippingProvider } from '@domain/models/shipping-provider.model';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import {
  ShippingProviderFormValue,
  toShippingProviderPayload,
} from './shipping-provider-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const CODE_MAX_LENGTH = 64;
const NAME_MAX_LENGTH = 255;

/**
 * `store`/`update` are message-only responses (`BaseController::handleStore`/
 * `handleUpdate`) — there is no created/updated record to patch the form
 * with, so both create and edit navigate back to the list on success and let
 * it refetch, matching Currencies/Taxes.
 */
@Component({
  selector: 'app-shipping-provider-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './shipping-provider-form.component.html',
  styleUrl: './shipping-provider-form.component.scss',
})
export class ShippingProviderFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'shippingProviders.form.createTitle' : 'shippingProviders.form.editTitle',
  );

  readonly form = this.fb.group({
    code: this.fb.control('', [Validators.required, Validators.maxLength(CODE_MAX_LENGTH)]),
    name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
    status: this.fb.control(true),
    supports_labels: this.fb.control(false),
    supports_tracking: this.fb.control(false),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.form.reset({
        code: '',
        name: '',
        status: true,
        supports_labels: false,
        supports_tracking: false,
      });
      this.form.markAsPristine();
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.patch(record);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    this.submitState.setFormError(null);
    this.trimCode();

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const payload = toShippingProviderPayload(this.form.getRawValue() as ShippingProviderFormValue);
    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(
          id === null ? 'shippingProviders.form.created' : 'shippingProviders.form.updated',
        );
        this.backToList();
      },
      error: (error: ApiError) => {
        // SHIPPROV-OPEN-2: update on an unknown id (after a successful GET)
        // returns 500, not 404 — treated the same as a genuine not-found.
        if (error.statusCode === 404 || (id !== null && error.statusCode >= 500)) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        // SHIPPROV-OPEN-3: a duplicate `code` normally 422s on `errors.code`,
        // but a validate/insert race can surface as a generic 500 — no
        // client-side pre-flight uniqueness check is added to "prevent" it
        // (that would race too); whatever the backend returns is handled here.
        this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  controlError(path: 'code' | 'name'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  backToList(): void {
    void this.router.navigate(['/shipping-providers']);
  }

  private patch(record: ShippingProvider): void {
    this.form.reset({
      code: record.code,
      name: record.name,
      status: record.status === 1,
      supports_labels: record.supports_labels === 1,
      supports_tracking: record.supports_tracking === 1,
    });

    this.form.markAsPristine();
  }

  private trimCode(): void {
    const current = this.form.controls.code.value;
    const trimmed = current.trim();
    if (current !== trimmed) {
      this.form.controls.code.setValue(trimmed);
    }
  }
}
